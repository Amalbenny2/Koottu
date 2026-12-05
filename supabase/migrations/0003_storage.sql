-- Private photo bucket. Upload only into your own folder; read only what you are allowed to see.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('media','media',false,5242880,array['image/jpeg']) on conflict(id) do nothing;

create function public.can_read_media(p_name text) returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and (
    split_part(p_name,'/',1)=auth.uid()::text
    or exists(select 1 from pets where photo=p_name and k_visible_pet(id))
    or exists(select 1 from posts where image=p_name and k_visible_post(id))) $$;
revoke all on function public.can_read_media(text) from public, anon;
grant execute on function public.can_read_media(text) to authenticated;

create policy koottu_media_insert on storage.objects for insert to authenticated
  with check (bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy koottu_media_read on storage.objects for select to authenticated
  using (bucket_id='media' and public.can_read_media(name));
create policy koottu_media_delete on storage.objects for delete to authenticated
  using (bucket_id='media' and (storage.foldername(name))[1]=auth.uid()::text);
