-- =====================================================================
--  Facturas · copia automática en Dropbox y en la bandeja de Holded
--  Pega TODO este archivo en Supabase -> SQL Editor -> New query -> Run.
--  Es idempotente: puedes ejecutarlo varias veces sin romper nada.
-- =====================================================================

alter table public.invoices
  add column if not exists dropbox_path  text,
  add column if not exists dropbox_error text,
  add column if not exists holded_id     text,
  add column if not exists holded_error  text;

-- Los usuarios solo pueden escribir estas columnas a través de esta función.
create or replace function public.registrar_sync(
  p_id            uuid,
  p_dropbox_path  text,
  p_dropbox_error text,
  p_holded_id     text,
  p_holded_error  text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_profile() then
    raise exception 'sin perfil';
  end if;

  update public.invoices
     set dropbox_path  = coalesce(p_dropbox_path, dropbox_path),
         dropbox_error = case when p_dropbox_path is not null then null
                              else coalesce(p_dropbox_error, dropbox_error) end,
         holded_id     = coalesce(p_holded_id, holded_id),
         holded_error  = case when p_holded_id is not null then null
                              else coalesce(p_holded_error, holded_error) end
   where id = p_id;
end;
$$;

revoke all on function public.registrar_sync(uuid, text, text, text, text) from public, anon;
grant execute on function public.registrar_sync(uuid, text, text, text, text) to authenticated;
