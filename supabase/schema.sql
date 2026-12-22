-- =====================================================================
--  Facturas · esquema completo para Supabase
--  Pega TODO este archivo en Supabase -> SQL Editor -> New query -> Run.
--  Es idempotente: puedes ejecutarlo varias veces sin romper nada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Perfiles (rol de cada usuario)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  role       text not null default 'cliente' check (role in ('admin', 'cliente')),
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists email text;
alter table public.profiles enable row level security;

-- ---------------------------------------------------------------------
-- 2. Funciones auxiliares (security definer: se saltan RLS de forma segura)
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  );
$$;

create or replace function public.has_profile()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public, anon;
revoke all on function public.has_profile() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.has_profile() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Trigger: cada usuario nuevo de auth.users recibe un perfil 'cliente'
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, email)
  values (new.id, 'cliente', new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Usuarios que ya existían antes de ejecutar este script
insert into public.profiles (id, role)
select u.id, 'cliente' from auth.users u
on conflict (id) do nothing;

-- Políticas de profiles: cada uno ve su perfil; el admin ve todos.
-- Nadie puede cambiar su rol desde la app (no hay políticas de update/insert/delete).
drop policy if exists "profiles: ver el propio" on public.profiles;
create policy "profiles: ver el propio"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- 4. Facturas
-- ---------------------------------------------------------------------
create table if not exists public.invoices (
  id           uuid primary key default gen_random_uuid(),
  file_path    text not null unique,
  file_name    text not null,
  mime_type    text,
  size_bytes   bigint check (size_bytes is null or size_bytes >= 0),
  invoice_date date not null default current_date,
  concept      text,
  amount       numeric(12, 2),
  uploaded_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists invoices_invoice_date_idx on public.invoices (invoice_date desc);

alter table public.invoices enable row level security;

drop policy if exists "invoices: leer con perfil" on public.invoices;
create policy "invoices: leer con perfil"
  on public.invoices for select
  to authenticated
  using ((select public.has_profile()));

drop policy if exists "invoices: insertar solo admin" on public.invoices;
drop policy if exists "invoices: insertar con perfil" on public.invoices;
create policy "invoices: insertar con perfil"
  on public.invoices for insert
  to authenticated
  with check ((select public.has_profile()) and uploaded_by = (select auth.uid()));

drop policy if exists "invoices: borrar solo admin" on public.invoices;
create policy "invoices: borrar solo admin"
  on public.invoices for delete
  to authenticated
  using ((select public.is_admin()));

grant select, delete on public.invoices to authenticated;
-- Al subir solo se pueden rellenar estas columnas (igual que 20261222_endurecimiento.sql).
revoke insert on public.invoices from authenticated;
grant insert (file_path, file_name, mime_type, size_bytes, invoice_date, concept, amount)
  on public.invoices to authenticated;
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'invoices' and column_name = 'file_hash') then
    grant insert (file_hash) on public.invoices to authenticated;
  end if;
end $$;
grant select on public.profiles to authenticated;

-- ---------------------------------------------------------------------
-- 5. Storage: bucket privado "facturas" (máx. 20 MB, solo PDF e imágenes)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('facturas', 'facturas', false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'])
on conflict (id) do update
  set public             = false,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "facturas: leer con perfil" on storage.objects;
create policy "facturas: leer con perfil"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'facturas' and (select public.has_profile()));

drop policy if exists "facturas: subir solo admin" on storage.objects;
drop policy if exists "facturas: subir con perfil" on storage.objects;
create policy "facturas: subir con perfil"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'facturas'
    and (select public.has_profile())
    and name ~ '^[0-9]{4}/(0[1-9]|1[0-2])/[0-9a-f-]{36}-[A-Za-z0-9._-]+$'
  );

drop policy if exists "facturas: borrar solo admin" on storage.objects;
create policy "facturas: borrar solo admin"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'facturas' and (select public.is_admin()));

-- =====================================================================
-- 6. Convertir tu usuario en administrador
--    (ejecútalo DESPUÉS de crear los usuarios; cambia TU_EMAIL por tu email)
-- =====================================================================
-- update profiles set role='admin' where id=(select id from auth.users where email='TU_EMAIL');
