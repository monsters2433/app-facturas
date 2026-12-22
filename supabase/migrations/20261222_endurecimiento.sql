-- =====================================================================
--  Facturas · endurecimiento de permisos (PENDIENTE DE APLICAR)
--  Supabase -> SQL Editor -> New query -> pegar todo -> Run. Idempotente.
--  Deshacer: ver los comentarios de cada bloque.
-- =====================================================================
begin;

-- Sin sesión no hace falta ningún permiso sobre las tablas.
-- Deshacer: grant all on public.invoices, public.profiles to anon;
revoke all on public.invoices, public.profiles from anon;
revoke truncate, references, trigger on public.invoices, public.profiles from authenticated;
revoke insert, update, delete on public.profiles from authenticated;

-- Al subir solo se pueden rellenar estas columnas (no el estado ni las marcas de Holded/Dropbox).
-- Deshacer: grant insert on public.invoices to authenticated;
revoke insert on public.invoices from authenticated;
grant insert (file_path, file_name, mime_type, size_bytes, invoice_date, concept, amount, file_hash)
  on public.invoices to authenticated;

-- Solo PDF y fotos (antes cualquier image/*, incluido SVG).
-- Deshacer: allowed_mime_types = array['application/pdf','image/*']
update storage.buckets
   set allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif']
 where id = 'facturas';

-- Si falla el guardado, quien subió el archivo puede borrar ese archivo suelto.
-- Deshacer: drop policy "facturas: borrar propio huerfano" on storage.objects;
drop policy if exists "facturas: borrar propio huerfano" on storage.objects;
create policy "facturas: borrar propio huerfano"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'facturas'
    and owner_id = (select auth.uid())::text
    and not exists (select 1 from public.invoices i where i.file_path = objects.name)
  );

create index if not exists invoices_uploaded_by_idx on public.invoices (uploaded_by);

commit;
