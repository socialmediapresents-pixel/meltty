-- Koiro 初期スキーマ（将来の Supabase 接続用。試作品では使わない）
-- 方針:
--   * 生年月日・権限・利用状態は accounts に置き、本人にも書き換えさせない
--   * 他人のプロフィールは関数経由で、ニックネーム・アイコン・ひとこと・話題だけを返す（性別・年齢・地域は扱わないか返さない）
--   * トークの相手決め・広告集計は security definer の関数だけが書き込む

create type account_status as enum ('active', 'suspended');
create type report_status as enum ('open', 'suspended', 'dismissed');
create type ad_placement as enum ('banner', 'talk', 'sponsor');

create table accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  status account_status not null default 'active',
  birthdate date,
  age_verified_at timestamptz,
  talk_count integer not null default 0,
  created_at timestamptz not null default now(),
  -- 年齢確認済みなら生年月日が必ずある
  check (age_verified_at is null or birthdate is not null)
);

-- 連絡先らしい内容か（src/lib/contact-guard.ts と同じ考え方の、サーバー側の最後の確認）
create function has_contact(body text) returns boolean
language sql immutable set search_path = '' as $$
  with t as (select lower(normalize(body, NFKC)) as plain),
  n as (select plain, translate(plain, '〇零一二三四五六七八九', '00123456789') as digits from t)
  select
    digits ~ '(^|[^0-9])(\+?81|0)([[:space:]\-‐-―ー−().・_/]*[0-9]){9,10}(?![[:space:]\-‐-―ー−().・_/]*[0-9])'
    or plain ~ 'https?://|www\.|[a-z0-9-]{2,}\.(com|net|org|jp|me|io|gg|link|app|tv|co|info|page)([^a-z]|$)'
    or plain ~ '@\s*[a-z0-9_.-]{3,}|(^|[^a-z])id\s*(は|:|=)\s*[a-z0-9_.-]{4,}'
    or plain ~ '連\s*絡\s*先|電話番号|携帯番号|けーばん|メアド|メールアドレス|カカオトーク|カカトーク'
    or plain ~ '(^|[^a-z])(l[\s._-]*i[\s._-]*n[\s._-]*e|insta|instagram|kakao|kakaotalk|telegram|discord|twitter|tiktok|skype|whatsapp|snapchat)(?![a-z])'
    or plain ~ '(^|[^ァ-ヶー格界準低岸産])(ライン(?!ナップ)|インスタ(?!ント)|テレグラム|ディスコード|ツイッター|ティックトック|スカイプ)'
    or plain ~ '(^|[^ぁ-ん]|[のはでも])らいん|(^|[^a-z])(id|アカウント|垢)(を|の)?(交換|教え)'
  from n
$$;

create table profiles (
  id uuid primary key references accounts (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 12 and not has_contact(nickname)),
  avatar text not null check (char_length(avatar) between 1 and 20),
  -- 非公開ストレージ上の場所。運営が許可するまで、ほかの会員には返さない
  photo_path text check (char_length(photo_path) <= 200),
  photo_approved boolean not null default false,
  bio text not null default '' check (char_length(bio) <= 60 and not has_contact(bio)),
  topics text[] not null default '{}' check (cardinality(topics) <= 5)
);

-- 話題ごとの待ち行列。1人が待てる話題は同時に1つ
create table talk_queue (
  member_id uuid primary key references accounts (id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 20),
  created_at timestamptz not null default now()
);
create index talk_queue_topic_idx on talk_queue (topic, created_at);

-- 同じ2人は一度しかつながらない
create table talks (
  id uuid primary key default gen_random_uuid(),
  topic text not null,
  user_a uuid not null references accounts (id) on delete cascade,
  user_b uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  a_read_at timestamptz,
  b_read_at timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index talks_b_idx on talks (user_b);

create table messages (
  id bigint generated always as identity primary key,
  talk_id uuid not null references talks (id) on delete cascade,
  sender_id uuid not null references accounts (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500 and not has_contact(body)),
  created_at timestamptz not null default now()
);
create index messages_talk_idx on messages (talk_id, id);
create index messages_sender_idx on messages (sender_id);

create table blocks (
  from_id uuid not null references accounts (id) on delete cascade,
  to_id uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index blocks_to_idx on blocks (to_id);

-- 通報者が退会しても記録は残す
create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references accounts (id) on delete set null,
  target_id uuid references accounts (id) on delete set null,
  reason text not null check (reason in ('dating', 'contact', 'money', 'harassment', 'sexual', 'underage', 'other')),
  detail text not null default '' check (char_length(detail) <= 500),
  status report_status not null default 'open',
  created_at timestamptz not null default now()
);
create index reports_status_idx on reports (status, created_at desc);
create index reports_reporter_idx on reports (reporter_id);
create index reports_target_idx on reports (target_id);

create table ads (
  id uuid primary key default gen_random_uuid(),
  placement ad_placement not null,
  sponsor text not null,
  title text not null,
  body text not null default '',
  cta text not null,
  icon text not null,
  link_url text,
  cpm numeric(10, 2) not null default 0 check (cpm >= 0),
  cpc numeric(10, 2) not null default 0 check (cpc >= 0),
  monthly_fee integer not null default 0 check (monthly_fee >= 0),
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('active', 'paused')),
  check (start_date <= end_date)
);

-- 表示1回ごとに行を増やさず、日ごとにまとめる
create table ad_daily_stats (
  date date not null,
  ad_id uuid not null references ads (id) on delete restrict,
  impressions integer not null default 0,
  clicks integer not null default 0,
  revenue numeric(14, 4) not null default 0,
  primary key (date, ad_id)
);

-- ---- 判定用の関数 ----

create function is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.accounts where id = (select auth.uid()) and role = 'admin' and status = 'active')
$$;

create function is_verified_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.accounts where id = (select auth.uid()) and status = 'active' and age_verified_at is not null)
$$;

-- 自分が参加していて、いまも使えるトークか
create function can_chat(target_talk uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified_member() and exists (
    select 1 from public.talks m
    join public.accounts partner on partner.id = case when m.user_a = (select auth.uid()) then m.user_b else m.user_a end
    where m.id = target_talk and m.closed_at is null
      and (select auth.uid()) in (m.user_a, m.user_b) and partner.status = 'active'
  )
$$;

-- ---- 会員の操作 ----

-- 話題を選んで待つ。話せる人がいればトークの id を返し、いなければ待ち行列に入って null を返す。
-- 相手は待っている順に決まり、会員が選ぶことはできない
create function start_talk(wanted text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  partner uuid;
  talk_id uuid;
begin
  if not public.is_verified_member() or not exists (select 1 from public.profiles where id = me) then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  -- 2人が同時に待ち始めても行き違わないよう、話題ごとに順番に処理する
  perform pg_advisory_xact_lock(hashtextextended(wanted, 0));
  delete from public.talk_queue where member_id = me;

  select q.member_id into partner
  from public.talk_queue q
  join public.accounts a on a.id = q.member_id
  where q.topic = wanted and a.status = 'active'
    and not exists (select 1 from public.talks t where t.user_a = least(me, q.member_id) and t.user_b = greatest(me, q.member_id))
    and not exists (select 1 from public.blocks b where (b.from_id = me and b.to_id = q.member_id) or (b.from_id = q.member_id and b.to_id = me))
  order by q.created_at
  limit 1
  for update of q skip locked;

  if partner is null then
    insert into public.talk_queue (member_id, topic) values (me, wanted);
    return null;
  end if;

  delete from public.talk_queue where member_id = partner;
  insert into public.talks (topic, user_a, user_b) values (wanted, least(me, partner), greatest(me, partner)) returning id into talk_id;
  update public.accounts set talk_count = talk_count + 1 where id in (me, partner);
  return talk_id;
end $$;

create function leave_queue() returns void
language sql security definer set search_path = '' as $$
  delete from public.talk_queue where member_id = (select auth.uid())
$$;

create function end_talk(target_talk uuid) returns void
language sql security definer set search_path = '' as $$
  update public.talks set closed_at = coalesce(closed_at, now()) where id = target_talk and (select auth.uid()) in (user_a, user_b)
$$;

create function mark_read(target_talk uuid) returns void
language sql security definer set search_path = '' as $$
  update public.talks set
    a_read_at = case when user_a = (select auth.uid()) then now() else a_read_at end,
    b_read_at = case when user_b = (select auth.uid()) then now() else b_read_at end
  where id = target_talk and (select auth.uid()) in (user_a, user_b)
$$;

-- いま話している相手のプロフィール
create function talk_partners()
returns table (talk_id uuid, topic text, id uuid, nickname text, avatar text, photo_path text, bio text, topics text[])
language sql stable security definer set search_path = '' as $$
  select m.id, m.topic, p.id, p.nickname, p.avatar, case when p.photo_approved then p.photo_path end, p.bio, p.topics
  from public.talks m
  join public.profiles p on p.id = case when m.user_a = (select auth.uid()) then m.user_b else m.user_a end
  join public.accounts a on a.id = p.id
  where (select auth.uid()) in (m.user_a, m.user_b) and m.closed_at is null and a.status = 'active' and public.is_verified_member()
$$;

-- 写真を差し替えたら、もう一度確認待ちにする
create function reset_photo_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.photo_path is distinct from old.photo_path then new.photo_approved := false; end if;
  return new;
end $$;
create trigger profiles_reset_photo before update on profiles for each row execute function reset_photo_approval();

-- 運営だけが、写真を許可するか消す。確認した写真と違うものに替わっていたら何もしない
create function review_photo(member uuid, seen_path text, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if approve then update public.profiles set photo_approved = true where id = member and photo_path = seen_path;
  else update public.profiles set photo_path = null where id = member and photo_path = seen_path;
  end if;
end $$;

create function close_talk_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.talks set closed_at = coalesce(closed_at, now())
  where user_a = least(new.from_id, new.to_id) and user_b = greatest(new.from_id, new.to_id);
  return new;
end $$;
create trigger blocks_close_talk after insert on blocks for each row execute function close_talk_on_block();

create function create_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.accounts (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function create_account();

-- 退会。関連データは外部キーの on delete cascade で消える
create function withdraw() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid()) and not public.is_admin()
$$;

create function record_ad_event(target_ad uuid, event text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  target public.ads;
begin
  if event not in ('impression', 'click') then raise exception 'unknown event'; end if;
  if not public.is_verified_member() then return; end if;
  select * into target from public.ads where id = target_ad and status = 'active' and today between start_date and end_date;
  if target.id is null then return; end if;
  insert into public.ad_daily_stats (date, ad_id, impressions, clicks, revenue)
  values (today, target_ad, (event = 'impression')::integer, (event = 'click')::integer,
          case event when 'impression' then target.cpm / 1000 else target.cpc end)
  on conflict (date, ad_id) do update set
    impressions = public.ad_daily_stats.impressions + excluded.impressions,
    clicks = public.ad_daily_stats.clicks + excluded.clicks,
    revenue = public.ad_daily_stats.revenue + excluded.revenue;
end $$;

-- ---- 行レベルセキュリティ ----

alter table accounts enable row level security;
alter table profiles enable row level security;
alter table talk_queue enable row level security;
alter table talks enable row level security;
alter table messages enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table ads enable row level security;
alter table ad_daily_stats enable row level security;

-- 既定の権限をいったん外し、必要なものだけ与える
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function is_admin, is_verified_member, has_contact, can_chat, start_talk, leave_queue, end_talk, mark_read, talk_partners, review_photo, withdraw, record_ad_event to authenticated;

grant select on accounts, profiles, talk_queue, talks, messages, blocks, reports, ads, ad_daily_stats to authenticated;
grant update (status) on accounts to authenticated;
grant insert (id, nickname, avatar, photo_path, bio, topics), update (nickname, avatar, photo_path, bio, topics) on profiles to authenticated;
grant insert (talk_id, sender_id, body) on messages to authenticated;
grant insert (from_id, to_id), delete on blocks to authenticated;
grant insert (reporter_id, target_id, reason, detail), update (status) on reports to authenticated;
grant insert, update on ads to authenticated;

create policy accounts_read on accounts for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
create policy accounts_admin_update on accounts for update to authenticated using ((select is_admin()) and role <> 'admin') with check ((select is_admin()));

create policy profiles_read on profiles for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
create policy profiles_insert on profiles for insert to authenticated with check (id = (select auth.uid()) and (select is_verified_member()));
create policy profiles_update on profiles for update to authenticated using (id = (select auth.uid()) and (select is_verified_member())) with check (id = (select auth.uid()));

create policy talk_queue_read on talk_queue for select to authenticated using (member_id = (select auth.uid()));

create policy talks_read on talks for select to authenticated using ((select auth.uid()) in (user_a, user_b) or (select is_admin()));

create policy messages_read on messages for select to authenticated using (can_chat(talk_id));
create policy messages_send on messages for insert to authenticated with check (sender_id = (select auth.uid()) and can_chat(talk_id));

create policy blocks_read on blocks for select to authenticated using (from_id = (select auth.uid()));
create policy blocks_insert on blocks for insert to authenticated with check (from_id = (select auth.uid()));
create policy blocks_delete on blocks for delete to authenticated using (from_id = (select auth.uid()));

create policy reports_insert on reports for insert to authenticated with check (reporter_id = (select auth.uid()) and target_id <> reporter_id and (select is_verified_member()));
create policy reports_admin_read on reports for select to authenticated using ((select is_admin()));
create policy reports_admin_update on reports for update to authenticated using ((select is_admin())) with check ((select is_admin()));

create policy ads_read on ads for select to authenticated using (status = 'active' or (select is_admin()));
create policy ads_admin_insert on ads for insert to authenticated with check ((select is_admin()));
create policy ads_admin_update on ads for update to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy ad_stats_admin_read on ad_daily_stats for select to authenticated using ((select is_admin()));
