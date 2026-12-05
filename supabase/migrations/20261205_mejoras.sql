-- =====================================================================
--  Mejoras 2026-12-05 (aplicada en Supabase el 05/12/2026)
--  Seguridad, edición, estado, duplicados, avisos por email y keepalive.
--  Idempotente: se puede ejecutar varias veces.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Perfiles: guardamos el email para poder enviar avisos
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists email text;

update public.profiles p
   set email = u.email
  from auth.users u
 where u.id = p.id
   and p.email is distinct from u.email;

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

-- Mejora 2: la función del trigger no debe poder llamarse desde la API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Emails a los que avisar cuando el usuario actual sube una factura (todos menos él).
create or replace function public.notification_recipients()
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select p.email
    from public.profiles p
   where p.id <> auth.uid()
     and p.email is not null
     and exists (select 1 from public.profiles me where me.id = auth.uid());
$$;

revoke all on function public.notification_recipients() from public, anon;
grant execute on function public.notification_recipients() to authenticated;

-- ---------------------------------------------------------------------
-- Facturas: estado (mejora 9), huella para duplicados (mejora 10), edición (mejora 4)
-- ---------------------------------------------------------------------
alter table public.invoices
  add column if not exists status text not null default 'pendiente',
  add column if not exists file_hash text,
  add column if not exists updated_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invoices_status_check') then
    alter table public.invoices
      add constraint invoices_status_check check (status in ('pendiente', 'revisada', 'contabilizada'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'invoices_file_hash_check') then
    alter table public.invoices
      add constraint invoices_file_hash_check check (file_hash is null or file_hash ~ '^[0-9a-f]{64}$');
  end if;
end $$;

create index if not exists invoices_file_hash_idx on public.invoices (file_hash) where file_hash is not null;

-- Al insertar, uploaded_by tiene que ser el propio usuario (no se puede suplantar).
drop policy if exists "invoices: insertar con perfil" on public.invoices;
create policy "invoices: insertar con perfil"
  on public.invoices for insert
  to authenticated
  with check ((select public.has_profile()) and uploaded_by = (select auth.uid()));

-- Editar datos: el admin cualquier factura; el cliente solo las que subió él.
drop policy if exists "invoices: editar admin o autor" on public.invoices;
create policy "invoices: editar admin o autor"
  on public.invoices for update
  to authenticated
  using ((select public.is_admin()) or uploaded_by = (select auth.uid()))
  with check ((select public.is_admin()) or uploaded_by = (select auth.uid()));

-- Solo se pueden cambiar estas columnas (nunca el archivo, el autor ni la huella).
revoke update on public.invoices from authenticated;
grant update (invoice_date, concept, amount, status, updated_at) on public.invoices to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function public.touch_updated_at() from public, anon, authenticated;

drop trigger if exists invoices_touch_updated_at on public.invoices;
create trigger invoices_touch_updated_at
  before update on public.invoices
  for each row execute function public.touch_updated_at();

-- Cambiar el estado: cualquier usuario con perfil, en cualquier factura
-- (así el cliente puede marcar como "contabilizada" lo que subió el admin).
create or replace function public.set_invoice_status(invoice_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_profile() then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  if new_status not in ('pendiente', 'revisada', 'contabilizada') then
    raise exception 'estado no válido' using errcode = '22023';
  end if;
  update public.invoices set status = new_status where id = invoice_id;
  if not found then
    raise exception 'factura no encontrada' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_invoice_status(uuid, text) from public, anon;
grant execute on function public.set_invoice_status(uuid, text) to authenticated;

-- ---------------------------------------------------------------------
-- Storage: solo se puede subir con la ruta que usa la app (AAAA/MM/uuid-nombre)
-- ---------------------------------------------------------------------
drop policy if exists "facturas: subir con perfil" on storage.objects;
create policy "facturas: subir con perfil"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'facturas'
    and (select public.has_profile())
    and name ~ '^[0-9]{4}/(0[1-9]|1[0-2])/[0-9a-f-]{36}-[A-Za-z0-9._-]+$'
  );

-- ---------------------------------------------------------------------
-- Mejora 1: ping diario para que el proyecto gratuito no se pause
-- ---------------------------------------------------------------------
create or replace function public.ping()
returns integer
language sql
stable
security invoker
set search_path = ''
as $$ select 1 $$;

grant execute on function public.ping() to anon, authenticated;
