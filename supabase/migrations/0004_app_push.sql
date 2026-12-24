-- iPhone アプリへのお知らせ通知（Apple の通知サービス）。ブラウザの通知とは宛先の形が違うので、別の表に置く
create table app_devices (
  token text primary key check (token ~ '^[0-9a-f]{64,200}$'),
  member_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index app_devices_member_idx on app_devices (member_id, created_at);
alter table app_devices enable row level security;
revoke all on app_devices from anon, authenticated;
grant select, delete on app_devices to service_role;

-- Apple に見せる証明は、短い間に何度も作り直すと断られるので、送信係が1つを使い回す
alter table push_config add column apns_jwt text, add column apns_jwt_at timestamptz;

create or replace function notify_member(target uuid, message text, path text) returns void
language plpgsql security definer set search_path = '' as $$
declare config public.push_config;
begin
  select * into config from public.push_config where url is not null;
  if config.url is null or not exists (select 1 from public.accounts where id = target and status = 'active') or not (
    exists (select 1 from public.push_subscriptions where member_id = target) or exists (select 1 from public.app_devices where member_id = target)
  ) then return; end if;
  perform net.http_post(url := config.url, body := jsonb_build_object('member', target, 'message', message, 'path', path),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', config.secret));
exception when others then raise warning 'push failed: %', sqlstate;
end $$;

-- 同じ端末で別の人がログインしたら、その端末は新しい人のものになる
create function save_app_device(device text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if not public.is_verified_member() then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.app_devices (token, member_id) values (device, me) on conflict (token) do update set member_id = me;
  delete from public.app_devices where token in (
    select token from public.app_devices where member_id = me order by (token = device) desc, created_at desc offset 10
  );
end $$;

create function remove_app_device(device text) returns void
language sql security definer set search_path = '' as $$
  delete from public.app_devices where token = device and member_id = (select auth.uid())
$$;
revoke execute on function save_app_device, remove_app_device from public, anon, authenticated;
grant execute on function save_app_device, remove_app_device to authenticated;
