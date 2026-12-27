-- Buckets. Folder convention: kyc-documents/<user_id>/..., property-*/<property_id>/...
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
  ('kyc-documents','kyc-documents',false,10485760,array['application/pdf','image/jpeg','image/png']),
  ('property-documents','property-documents',false,20971520,array['application/pdf','image/jpeg','image/png']),
  ('property-media','property-media',true,52428800,array['image/jpeg','image/png','image/webp','model/gltf-binary'])
on conflict (id) do nothing;

create function public.folder_uuid(name text) returns uuid language sql immutable as
$$ select case when split_part(name,'/',1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then split_part(name,'/',1)::uuid end $$;
revoke execute on function public.folder_uuid(text) from public;
grant execute on function public.folder_uuid(text) to anon, authenticated;

create policy kyc_insert on storage.objects for insert to authenticated
  with check (bucket_id='kyc-documents' and public.folder_uuid(name)=auth.uid());
create policy kyc_read on storage.objects for select to authenticated
  using (bucket_id='kyc-documents' and (public.folder_uuid(name)=auth.uid() or public.has_permission('kyc.review')));

create policy pdoc_insert on storage.objects for insert to authenticated
  with check (bucket_id='property-documents' and public.can_edit_property(public.folder_uuid(name)));
create policy pdoc_read on storage.objects for select to authenticated
  using (bucket_id='property-documents' and (public.owns_property(public.folder_uuid(name)) or public.has_permission('properties.review')));

create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id='property-media' and public.can_edit_property(public.folder_uuid(name)));
create policy media_read on storage.objects for select
  using (bucket_id='property-media' and public.can_view_property(public.folder_uuid(name)));
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id='property-media' and public.can_edit_property(public.folder_uuid(name)));
