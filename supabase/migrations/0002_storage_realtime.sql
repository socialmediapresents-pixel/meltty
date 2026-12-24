-- 写真の置き場所と、新しいメッセージの通知（Supabase の機能を使う部分）

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 200000, '{image/jpeg}');

create function photo_in_use(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where photo_path = path)
    or exists (select 1 from public.threads where photo_path = path)
    or exists (select 1 from public.posts where photo_path = path)
$$;

-- 自分のフォルダに、1日100枚まで。許可された写真を同じ名前の別の写真に差し替えられないよう、使用中の名前には置けない
create function can_upload_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified_member() and split_part(path, '/', 1) = (select auth.uid())::text and not public.photo_in_use(path)
    and (select count(*) from storage.objects where bucket_id = 'photos' and name like (select auth.uid())::text || '/%' and created_at > now() - interval '1 day') < 100
$$;

-- 本人と運営のほかは、許可済みで、投稿した人を見てよいときだけ見られる
create function can_view_photo(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or (public.is_verified_member() and (
    split_part(path, '/', 1) = (select auth.uid())::text
    or exists (select 1 from public.profiles where photo_path = path and photo_approved and public.can_see(id))
    or exists (select 1 from public.threads where photo_path = path and photo_approved and public.can_see(author_id))
    or exists (select 1 from public.posts where photo_path = path and photo_approved and public.can_see(author_id))
  ))
$$;
create index profiles_photo_idx on profiles (photo_path) where photo_path is not null;
create index threads_photo_idx on threads (photo_path) where photo_path is not null;
create index posts_photo_idx on posts (photo_path) where photo_path is not null;

revoke execute on function photo_in_use, can_upload_photo, can_view_photo from public, anon, authenticated;
grant execute on function can_upload_photo, can_view_photo to authenticated;

create policy photos_read on storage.objects for select to authenticated using (bucket_id = 'photos' and public.can_view_photo(name));
create policy photos_upload on storage.objects for insert to authenticated with check (bucket_id = 'photos' and public.can_upload_photo(name));
create policy photos_delete on storage.objects for delete to authenticated
using (bucket_id = 'photos' and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.is_admin())));

-- 届くのは、読む権限（行レベルセキュリティ）がある人だけ
alter publication supabase_realtime add table messages, talks;
