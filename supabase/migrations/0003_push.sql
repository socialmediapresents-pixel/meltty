-- お知らせ通知（Web Push）。申し込み・OK・メッセージが届いたら、Edge Function「push」を呼んで相手の端末に送る
create extension if not exists pg_net with schema extensions;

-- 送信係の場所と鍵。会員からは見えない。url が空の間は何も送らない。鍵は、送信係が初めて動いたときに自分で作る
create table push_config (
  only_row boolean primary key default true check (only_row),
  url text,
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  public_key text,
  private_key jsonb
);
insert into push_config default values;

-- 通知を受け取る端末。サーバーから呼び出す先になるので、各社の通知サービス以外の宛先は入れさせない
create table push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  member_id uuid not null references accounts (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index push_subscriptions_member_idx on push_subscriptions (member_id, created_at);

-- 通知の失敗で、メッセージや申し込みそのものを止めない
create function notify_member(target uuid, message text, path text) returns void
language plpgsql security definer set search_path = '' as $$
declare config public.push_config;
begin
  select * into config from public.push_config where url is not null;
  if config.url is null or not exists (
    select 1 from public.push_subscriptions s join public.accounts a on a.id = s.member_id where s.member_id = target and a.status = 'active'
  ) then return; end if;
  perform net.http_post(url := config.url, body := jsonb_build_object('member', target, 'message', message, 'path', path),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', config.secret));
exception when others then raise warning 'push failed: %', sqlstate;
end $$;

create function nickname_of(member uuid) returns text
language sql stable security definer set search_path = '' as $$
  select nickname from public.profiles where id = member
$$;

-- メッセージの中身は、ロック画面に出さない
create function push_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_member(case when t.user_a = new.sender_id then t.user_b else t.user_a end, public.nickname_of(new.sender_id) || 'さんからメッセージが届きました', '/chat/' || t.id)
  from public.talks t where t.id = new.talk_id;
  return null;
end $$;
create trigger messages_push after insert on messages for each row execute function push_message();

create function push_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify_member(new.to_id, public.nickname_of(new.from_id) || 'さんからトークの申し込みが届きました', '/talks');
  return null;
end $$;
create trigger talk_requests_push after insert on talk_requests for each row execute function push_request();

-- トークは、申し込まれた人が OK したときにだけできる。申し込んだ人に知らせる
create function push_accepted() returns trigger
language plpgsql security definer set search_path = '' as $$
declare accepter uuid := auth.uid();
begin
  if accepter in (new.user_a, new.user_b) then
    perform public.notify_member(case when new.user_a = accepter then new.user_b else new.user_a end, public.nickname_of(accepter) || 'さんが申し込みをOKしました', '/chat/' || new.id);
  end if;
  return null;
end $$;
create trigger talks_push after insert on talks for each row execute function push_accepted();

-- 鍵がまだなければ、送信係に作らせる。できるまでは null を返す
create function push_public_key() returns text
language plpgsql security definer set search_path = '' as $$
declare config public.push_config;
begin
  if not public.is_verified_member() then return null; end if;
  select * into config from public.push_config where url is not null;
  if config.url is not null and config.public_key is null then
    perform net.http_post(url := config.url, body := '{}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', config.secret));
  end if;
  return config.public_key;
end $$;

-- 同じ端末で別の人がログインしたら、その端末は新しい人のものになる。初めての端末には、届くか確かめる通知を送る
create function save_push(device text, device_key text, device_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  known boolean;
begin
  if not public.is_verified_member() then raise exception 'not allowed' using errcode = '42501'; end if;
  known := exists (select 1 from public.push_subscriptions where endpoint = device and member_id = me);
  insert into public.push_subscriptions (endpoint, member_id, p256dh, auth) values (device, me, device_key, device_auth)
  on conflict (endpoint) do update set member_id = me, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_subscriptions where endpoint in (
    select endpoint from public.push_subscriptions where member_id = me order by (endpoint = device) desc, created_at desc offset 10
  );
  if not known then perform public.notify_member(me, 'お知らせ通知がオンになりました', '/me/notifications'); end if;
end $$;

create function remove_push(device text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = device and member_id = (select auth.uid())
$$;

alter table push_config enable row level security;
alter table push_subscriptions enable row level security;
revoke all on push_config, push_subscriptions from anon, authenticated;
grant select, update on push_config to service_role;
grant select, delete on push_subscriptions to service_role;
revoke execute on function notify_member, nickname_of, push_message, push_request, push_accepted, push_public_key, save_push, remove_push from public, anon, authenticated;
grant execute on function push_public_key, save_push, remove_push to authenticated;
