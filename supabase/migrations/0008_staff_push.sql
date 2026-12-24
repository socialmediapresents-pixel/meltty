-- 新しい通報と、確認待ちの写真を、運営の端末に知らせる
-- staff_alerts は、運営の人がふだん使う会員アカウントにも同じ通知を送るための印。管理画面で付ける。見られる情報は増えない
alter table accounts add column staff_alerts boolean not null default false;

create function notify_staff(message text, path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_member(id, message, path) from public.accounts where status = 'active' and (role = 'admin' or staff_alerts);
end $$;

create function push_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_staff('【運営】新しい通報があります。管理者でログインして確認してください', '/admin/reports');
  return null;
end $$;
create trigger reports_push after insert on reports for each row execute function push_report();

create function push_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_staff('【運営】確認待ちの写真があります。管理者でログインして確認してください', '/admin/photos');
  return null;
end $$;
create trigger profiles_photo_push after insert on profiles for each row when (new.photo_path is not null) execute function push_photo();
create trigger profiles_photo_change_push after update on profiles for each row when (new.photo_path is not null and new.photo_path is distinct from old.photo_path) execute function push_photo();
create trigger threads_photo_push after insert on threads for each row when (new.photo_path is not null) execute function push_photo();
create trigger posts_photo_push after insert on posts for each row when (new.photo_path is not null) execute function push_photo();

-- 管理者も、端末を登録できるようにする（管理者には年齢の申告がない）
create function can_get_push() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_verified_member() or public.is_admin() $$;

create or replace function push_public_key() returns text
language plpgsql security definer set search_path = '' as $$
declare config public.push_config;
begin
  if not public.can_get_push() then return null; end if;
  select * into config from public.push_config where url is not null;
  if config.url is not null and config.public_key is null then
    perform net.http_post(url := config.url, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', config.secret));
  end if;
  return config.public_key;
end $$;

create or replace function save_push(device text, device_key text, device_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  known boolean;
begin
  if not public.can_get_push() then raise exception 'not allowed' using errcode = '42501'; end if;
  known := exists (select 1 from public.push_subscriptions where endpoint = device and member_id = me);
  insert into public.push_subscriptions (endpoint, member_id, p256dh, auth) values (device, me, device_key, device_auth)
  on conflict (endpoint) do update set member_id = me, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_subscriptions where endpoint in (
    select endpoint from public.push_subscriptions where member_id = me order by (endpoint = device) desc, created_at desc offset 10
  );
  if not known then perform public.notify_member(me, 'お知らせ通知がオンになりました', case when public.is_admin() then '/admin/notifications' else '/me/notifications' end); end if;
end $$;

create or replace function save_app_device(device text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.can_get_push() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.app_devices (token, member_id) values (device, me) on conflict (token) do update set member_id = me;
  delete from public.app_devices where token in (
    select token from public.app_devices where member_id = me order by (token = device) desc, created_at desc offset 10
  );
end $$;
revoke execute on function notify_staff, push_report, push_photo, can_get_push from public, anon, authenticated;
