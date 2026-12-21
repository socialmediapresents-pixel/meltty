-- Meetly 初期スキーマ（将来の Supabase 接続用。試作品では使わない）
-- 方針:
--   * 生年月日・権限・利用状態は accounts に置き、本人にも書き換えさせない
--   * 他人のプロフィールは関数経由で、年齢だけを返す
--   * いいね・マッチング・広告集計は security definer の関数だけが書き込む

create type gender as enum ('female', 'male');
create type swipe_kind as enum ('like', 'skip');
create type account_status as enum ('active', 'suspended');
create type report_status as enum ('open', 'suspended', 'dismissed');
create type ad_placement as enum ('banner', 'swipe', 'sponsor');

create table accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'admin')),
  status account_status not null default 'active',
  birthdate date,
  age_verified_at timestamptz,
  swipe_count integer not null default 0,
  created_at timestamptz not null default now(),
  -- 年齢確認済みなら生年月日が必ずある
  check (age_verified_at is null or birthdate is not null)
);

create table profiles (
  id uuid primary key references accounts (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 12),
  gender gender not null,
  prefecture text not null,
  job text not null default '' check (char_length(job) <= 20),
  bio text not null default '' check (char_length(bio) <= 300),
  interests text[] not null default '{}' check (cardinality(interests) <= 8),
  photos text[] not null check (cardinality(photos) between 1 and 6),
  last_active_at timestamptz not null default now()
);
-- 「異性を、最近使った順に」探すための索引
create index profiles_discover_idx on profiles (gender, last_active_at desc);
create index profiles_area_idx on profiles (gender, prefecture, last_active_at desc);

create table swipes (
  from_id uuid not null references accounts (id) on delete cascade,
  to_id uuid not null references accounts (id) on delete cascade,
  kind swipe_kind not null,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index swipes_to_idx on swipes (to_id);

create table matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references accounts (id) on delete cascade,
  user_b uuid not null references accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  a_read_at timestamptz,
  b_read_at timestamptz,
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index matches_b_idx on matches (user_b);

create table messages (
  id bigint generated always as identity primary key,
  match_id uuid not null references matches (id) on delete cascade,
  sender_id uuid not null references accounts (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index messages_match_idx on messages (match_id, id);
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
  reason text not null check (reason in ('money', 'fake', 'harassment', 'sexual', 'underage', 'other')),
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

create function age_of(birthdate date) returns integer
language sql stable set search_path = '' as $$
  select extract(year from age((now() at time zone 'Asia/Tokyo')::date, birthdate))::integer
$$;

-- 自分が参加していて、いまも使えるチャットか
create function can_chat(target_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified_member() and exists (
    select 1 from public.matches m
    join public.accounts partner on partner.id = case when m.user_a = (select auth.uid()) then m.user_b else m.user_a end
    where m.id = target_match and m.closed_at is null
      and (select auth.uid()) in (m.user_a, m.user_b) and partner.status = 'active'
  )
$$;

-- ---- 会員の操作 ----

-- 候補を返す。areas が null なら全国、max_age が null なら上限なし
create function discover_candidates(areas text[], min_age integer, max_age integer, batch integer default 20)
returns table (id uuid, nickname text, gender gender, age integer, prefecture text, job text, bio text, interests text[], photos text[])
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.gender, public.age_of(a.birthdate), p.prefecture, p.job, p.bio, p.interests, p.photos
  from public.profiles p
  join public.accounts a on a.id = p.id
  where public.is_verified_member()
    and p.gender <> (select me.gender from public.profiles me where me.id = (select auth.uid()))
    and (areas is null or p.prefecture = any (areas))
    and a.status = 'active' and a.role = 'member' and a.age_verified_at is not null
    and public.age_of(a.birthdate) >= greatest(min_age, 18)
    and (max_age is null or public.age_of(a.birthdate) <= max_age)
    and not exists (select 1 from public.swipes s where s.from_id = (select auth.uid()) and s.to_id = p.id)
    and not exists (select 1 from public.blocks b where b.from_id = (select auth.uid()) and b.to_id = p.id)
    and not exists (select 1 from public.blocks b where b.from_id = p.id and b.to_id = (select auth.uid()))
  order by p.last_active_at desc
  limit least(greatest(batch, 1), 50)
$$;

-- スワイプを記録し、相互いいねならマッチの id を返す
create function record_swipe(target uuid, swipe swipe_kind) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  first_id uuid := least(auth.uid(), target);
  second_id uuid := greatest(auth.uid(), target);
  match_id uuid;
begin
  if not public.is_verified_member() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.profiles mine, public.profiles theirs
    join public.accounts a on a.id = theirs.id
    where mine.id = me and theirs.id = target and mine.gender <> theirs.gender and a.status = 'active'
  ) or exists (
    select 1 from public.blocks where (from_id = me and to_id = target) or (from_id = target and to_id = me)
  ) then
    raise exception 'target is not available' using errcode = 'P0002';
  end if;

  -- 2人が同時にいいねしてもマッチを取りこぼさないよう、ペア単位で順番に処理する
  perform pg_advisory_xact_lock(hashtextextended(first_id::text || second_id::text, 0));

  insert into public.swipes (from_id, to_id, kind) values (me, target, swipe) on conflict do nothing;
  if not found then return null; end if;
  update public.accounts set swipe_count = swipe_count + 1 where id = me;

  if swipe = 'like' and exists (select 1 from public.swipes where from_id = target and to_id = me and kind = 'like') then
    insert into public.matches (user_a, user_b) values (first_id, second_id)
    on conflict (user_a, user_b) do update set closed_at = null
    returning id into match_id;
  end if;
  return match_id;
end $$;

create function mark_read(target_match uuid) returns void
language sql security definer set search_path = '' as $$
  update public.matches set
    a_read_at = case when user_a = (select auth.uid()) then now() else a_read_at end,
    b_read_at = case when user_b = (select auth.uid()) then now() else b_read_at end
  where id = target_match and (select auth.uid()) in (user_a, user_b)
$$;

-- マッチング相手のプロフィール（年齢のみ、生年月日は返さない）
create function match_partners()
returns table (match_id uuid, id uuid, nickname text, gender gender, age integer, prefecture text, job text, bio text, interests text[], photos text[])
language sql stable security definer set search_path = '' as $$
  select m.id, p.id, p.nickname, p.gender, public.age_of(a.birthdate), p.prefecture, p.job, p.bio, p.interests, p.photos
  from public.matches m
  join public.profiles p on p.id = case when m.user_a = (select auth.uid()) then m.user_b else m.user_a end
  join public.accounts a on a.id = p.id
  where (select auth.uid()) in (m.user_a, m.user_b) and m.closed_at is null and a.status = 'active' and public.is_verified_member()
$$;

create function close_match_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.matches set closed_at = coalesce(closed_at, now())
  where user_a = least(new.from_id, new.to_id) and user_b = greatest(new.from_id, new.to_id);
  return new;
end $$;
create trigger blocks_close_match after insert on blocks for each row execute function close_match_on_block();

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
alter table swipes enable row level security;
alter table matches enable row level security;
alter table messages enable row level security;
alter table blocks enable row level security;
alter table reports enable row level security;
alter table ads enable row level security;
alter table ad_daily_stats enable row level security;

-- 既定の権限をいったん外し、必要なものだけ与える
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function is_admin, is_verified_member, age_of, can_chat, discover_candidates, record_swipe, mark_read, match_partners, withdraw, record_ad_event to authenticated;

grant select on accounts, profiles, swipes, matches, messages, blocks, reports, ads, ad_daily_stats to authenticated;
grant update (status) on accounts to authenticated;
grant insert (id, nickname, gender, prefecture, job, bio, interests, photos) on profiles to authenticated;
-- 性別は登録後に変更できない
grant update (nickname, prefecture, job, bio, interests, photos, last_active_at) on profiles to authenticated;
grant delete on swipes to authenticated;
grant insert (match_id, sender_id, body) on messages to authenticated;
grant insert (from_id, to_id), delete on blocks to authenticated;
grant insert (reporter_id, target_id, reason, detail), update (status) on reports to authenticated;
grant insert, update on ads to authenticated;

create policy accounts_read on accounts for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
create policy accounts_admin_update on accounts for update to authenticated using ((select is_admin()) and role <> 'admin') with check ((select is_admin()));

create policy profiles_read on profiles for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
create policy profiles_insert on profiles for insert to authenticated with check (id = (select auth.uid()) and (select is_verified_member()));
create policy profiles_update on profiles for update to authenticated using (id = (select auth.uid()) and (select is_verified_member())) with check (id = (select auth.uid()));

create policy swipes_read on swipes for select to authenticated using (from_id = (select auth.uid()));
create policy swipes_reset_skips on swipes for delete to authenticated using (from_id = (select auth.uid()) and kind = 'skip');

create policy matches_read on matches for select to authenticated using ((select auth.uid()) in (user_a, user_b) or (select is_admin()));

create policy messages_read on messages for select to authenticated using (can_chat(match_id));
create policy messages_send on messages for insert to authenticated with check (sender_id = (select auth.uid()) and can_chat(match_id));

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
