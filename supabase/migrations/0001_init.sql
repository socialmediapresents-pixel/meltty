-- Koiro 初期スキーマ（NEXT_PUBLIC_DATA_SOURCE=supabase のときに使う。試作品モードでは使わない）
-- 方針:
--   * 生年月日・権限・利用状態は accounts に置き、本人にも書き換えさせない
--   * 他人のプロフィールは関数経由で、ニックネーム・アイコン・ひとこと・話題・都道府県（任意）だけを返す（性別は扱わず、年齢は返さない）
--   * トークの相手決め・広告集計は security definer の関数だけが書き込む

create type account_status as enum ('active', 'suspended');
create type report_status as enum ('open', 'suspended', 'removed', 'dismissed');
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

-- 飾り文字を普通の文字に直し、下線などの重ね記号を取り除く
create function plain_text(body text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(normalize(body, NFKC), '[\u0300-\u036f\u20d0-\u20ff]', '', 'g'))
$$;

-- 掲示板で、交際や会う相手の募集か、18歳未満と分かる投稿か
create function has_solicitation(body text) returns boolean
language sql immutable set search_path = '' as $$
  select public.plain_text(body) ~ '(彼氏|彼女|恋人|セフレ).{0,4}(募集|ほしい|欲しい|なって)|セフレ|(パパ|ママ)活|援交|ワンナイト|出会い(目的|募集|希望|を?(探|求))|出会いたい|(会える|会いたい)人|マッチング|個チャ|(^|[^a-z])(jk|jc)(?![a-z])|女子高生|(高校生|中学生|小学生|未成年)(です|だけど|でも)'
$$;

-- 連絡先らしい内容か（src/lib/contact-guard.ts と同じ考え方の、サーバー側の最後の確認）
create function has_contact(body text) returns boolean
language sql immutable set search_path = '' as $$
  with t as (select public.plain_text(body) as plain),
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
  nickname text not null check (char_length(nickname) between 1 and 12 and not has_contact(nickname) and plain_text(nickname) !~* '運営|公式|koiro|コイロ'),
  avatar text not null check (char_length(avatar) between 1 and 20),
  -- 非公開ストレージ上の場所。運営が許可するまで、ほかの会員には返さない
  photo_path text check (char_length(photo_path) <= 200),
  photo_approved boolean not null default false,
  bio text not null default '' check (char_length(bio) <= 60 and not has_contact(bio)),
  topics text[] not null default '{}' check (cardinality(topics) <= 5),
  prefecture text check (prefecture in ('北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県','茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県','新潟県','富山県','石川県','福井県','山梨県','長野県','岐阜県','静岡県','愛知県','三重県','滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県','鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県','福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県'))
);
create index profiles_prefecture_idx on profiles (prefecture);
create index profiles_topics_idx on profiles using gin (topics);

-- 契約の状態。決済会社からの通知を受けたサーバーだけが書く
create table subscriptions (
  member_id uuid primary key references accounts (id) on delete cascade,
  provider_id text not null unique,
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false
);

-- 1日に使った回数（日本時間）。投稿を消しても戻さない
create table daily_usage (
  member_id uuid not null references accounts (id) on delete cascade,
  date date not null,
  talks integer not null default 0,
  photos integer not null default 0,
  primary key (member_id, date)
);

-- トークの申し込み。同じ相手には一度しか送れない。断られたことを知られないよう、表は直接読ませない
create table talk_requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references accounts (id) on delete cascade,
  to_id uuid not null references accounts (id) on delete cascade,
  topic text not null check (char_length(topic) between 1 and 20),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  check (from_id <> to_id),
  unique (from_id, to_id)
);
create index talk_requests_to_idx on talk_requests (to_id);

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

-- 掲示板。返信の数と最後の時刻は、並べ替えのためトリガーで数えておく
create table threads (
  id uuid primary key default gen_random_uuid(),
  topic text not null check (char_length(topic) between 1 and 20),
  title text not null check (char_length(btrim(title)) between 1 and 40 and not has_contact(title) and not has_solicitation(title)),
  body text not null check (char_length(btrim(body)) between 1 and 500 and not has_contact(body) and not has_solicitation(body)),
  -- 運営が出す「今日のお題」だけ、投稿者が空で日付が入る。会員は daily_on を書き込めない
  author_id uuid references accounts (id) on delete cascade,
  daily_on date unique,
  photo_path text check (char_length(photo_path) <= 200),
  photo_approved boolean not null default false,
  reply_count integer not null default 0,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  check ((author_id is null) = (daily_on is not null))
);
create index threads_popular_idx on threads (reply_count desc, created_at desc);
create index threads_newest_idx on threads (created_at desc);
create index threads_author_idx on threads (author_id, created_at);

create table posts (
  id bigint generated always as identity primary key,
  thread_id uuid not null references threads (id) on delete cascade,
  author_id uuid not null references accounts (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500 and not has_contact(body) and not has_solicitation(body)),
  photo_path text check (char_length(photo_path) <= 200),
  photo_approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index posts_thread_idx on posts (thread_id, id);
create index posts_author_idx on posts (author_id);

create table favorites (
  member_id uuid not null references accounts (id) on delete cascade,
  thread_id uuid not null references threads (id) on delete cascade,
  primary key (member_id, thread_id)
);
create index favorites_thread_idx on favorites (thread_id);

-- 通報者が退会しても記録は残す
create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references accounts (id) on delete set null,
  target_id uuid references accounts (id) on delete set null,
  reason text not null check (reason in ('dating', 'contact', 'money', 'harassment', 'sexual', 'underage', 'other')),
  detail text not null default '' check (char_length(detail) <= 500),
  -- 掲示板の投稿への通報。quote は通報した時点の文章
  thread_id uuid references threads (id) on delete set null,
  post_id bigint references posts (id) on delete set null,
  quote text check (char_length(quote) <= 600),
  status report_status not null default 'open',
  created_at timestamptz not null default now()
);
create index reports_status_idx on reports (status, created_at desc);
create index reports_reporter_idx on reports (reporter_id);
create index reports_target_idx on reports (target_id);
create index reports_thread_idx on reports (thread_id);
create index reports_post_idx on reports (post_id);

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

-- その人の投稿を見てよいか（利用中で、互いにブロックしていない）
create function can_see(author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified_member()
    and exists (select 1 from public.accounts where id = author and status = 'active')
    and not exists (select 1 from public.blocks b where (b.from_id = (select auth.uid()) and b.to_id = author) or (b.from_id = author and b.to_id = (select auth.uid())))
$$;

create function can_see_thread(author uuid, daily date) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when daily is not null then public.is_verified_member() else public.can_see(author) end
$$;

-- 全員無料の期間。goal が空の間は終わらない（有料プランを始めるまで）。goal を入れると、会員がその人数になったときに終わる。一度終わったら、退会で人数が減っても戻さない
create table campaign (
  only_row boolean primary key default true check (only_row),
  goal integer check (goal > 0),
  ended_at timestamptz
);
insert into campaign default values;

create function is_campaign() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.campaign where ended_at is null)
$$;

create function end_campaign() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_campaign() then
    update public.campaign set ended_at = now()
    where ended_at is null and (select count(*) from public.accounts where role = 'member' and age_verified_at is not null) >= goal;
  end if;
  return null;
end $$;
-- 登録の時点ではまだ年齢確認前なので、数えるのは年齢確認が終わったときだけにする
create trigger accounts_end_campaign after update of age_verified_at on accounts for each statement execute function end_campaign();

-- 全員無料の期間中か、契約中か、登録から1か月（日本時間の日付で数える）の無料期間中か
create function is_premium(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_campaign()
    or exists (select 1 from public.subscriptions where member_id = member and current_period_end > now())
    or exists (select 1 from public.accounts where id = member
      and (now() at time zone 'Asia/Tokyo')::date < (created_at at time zone 'Asia/Tokyo')::date + interval '1 month')
$$;

-- 写真付きの投稿を数え、無料の上限を超えたら止める
create function count_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare used integer;
begin
  if new.photo_path is null then return new; end if;
  insert into public.daily_usage as u (member_id, date, photos) values (new.author_id, (now() at time zone 'Asia/Tokyo')::date, 1)
  on conflict (member_id, date) do update set photos = u.photos + 1 returning u.photos into used;
  if used > 3 and not public.is_premium(new.author_id) then raise exception 'photo limit' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger threads_photo_limit before insert on threads for each row execute function count_photo();
create trigger posts_photo_limit before insert on posts for each row execute function count_photo();

-- ---- 会員の操作 ----

-- 掲示板の一覧。sort は popular / newest / favorite。今日のお題は別に出すので、さがしたときとお気に入り以外では除く
create function list_threads(sort text, search text default '', search_topics text[] default '{}', only_thread uuid default null, batch integer default 50)
returns table (id uuid, topic text, title text, body text, reply_count integer, last_at timestamptz, created_at timestamptz, favorite boolean, photo_path text, photo_approved boolean, daily_on date, author_id uuid, nickname text, avatar text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.topic, t.title, t.body, t.reply_count, t.last_at, t.created_at, f.member_id is not null,
    case when t.photo_approved or t.author_id = (select auth.uid()) then t.photo_path end, t.photo_approved, t.daily_on, t.author_id, p.nickname, p.avatar
  from public.threads t
  left join public.profiles p on p.id = t.author_id
  left join public.favorites f on f.thread_id = t.id and f.member_id = (select auth.uid())
  where (only_thread is null or t.id = only_thread)
    and (sort <> 'favorite' or f.member_id is not null)
    and (search = '' or t.topic = any (search_topics) or strpos(lower(t.title || ' ' || t.body), lower(search)) > 0)
    and (sort = 'favorite' or search <> '' or only_thread is not null or t.daily_on is distinct from (now() at time zone 'Asia/Tokyo')::date)
    and (p.id is not null or t.daily_on is not null)
    and public.can_see_thread(t.author_id, t.daily_on)
  order by case when sort = 'popular' then t.reply_count end desc nulls last, t.created_at desc
  limit least(greatest(batch, 1), 50)
$$;

-- お題の候補。src/lib/daily.ts と同じ内容（テストで確かめる）
create table daily_prompts (
  position integer primary key,
  topic text not null,
  title text not null
);
insert into daily_prompts values
  (0, 'chat', '今日いちばん笑ったことは？'),
  (1, 'food', '最後の晩ごはんに選ぶなら、何にする？'),
  (2, 'movie', '人にすすめて喜ばれた映画は？'),
  (3, 'music', '元気を出したい朝に聴く曲は？'),
  (4, 'game', 'いちばん長く遊んだゲームは？'),
  (5, 'book', '何度も読み返した本やマンガは？'),
  (6, 'pet', '動物に言われてみたいひとことは？'),
  (7, 'travel', '旅先で食べた、忘れられない味は？'),
  (8, 'sports', '観ていて思わず声が出た試合は？'),
  (9, 'work', '集中したいとき、最初にすることは？'),
  (10, 'chat', '最近買ってよかった小さなものは？'),
  (11, 'food', 'おにぎりの具、ひとつだけ選ぶなら？'),
  (12, 'movie', '続きが気になって夜ふかしした作品は？'),
  (13, 'music', '歌詞を全部おぼえている曲は？'),
  (14, 'game', '思い出のゲーム音楽は？'),
  (15, 'book', '表紙で選んで当たりだった一冊は？'),
  (16, 'pet', 'もし一日だけ動物になれるなら？'),
  (17, 'travel', 'かばんに必ず入れるものは？'),
  (18, 'sports', '学生のころ、体育で好きだった種目は？'),
  (19, 'work', '今日の自分をほめるなら、どこ？'),
  (20, 'chat', '子どものころの、今思うとふしぎな遊びは？'),
  (21, 'food', '目玉焼きには何をかける？'),
  (22, 'chat', '休みの日、最初にすることは？'),
  (23, 'food', 'コンビニでつい買うものは？'),
  (24, 'music', 'カラオケの1曲目は？'),
  (25, 'movie', '好きな悪役は？'),
  (26, 'book', '登場人物と友だちになれるなら、だれ？'),
  (27, 'chat', 'この季節でいちばん好きなところは？');

-- 今日のお題の id。まだなければ、その日の最初に開いた人の操作で1件だけ作る
create function daily_thread() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  found uuid;
begin
  if not public.is_verified_member() then return null; end if;
  select id into found from public.threads where daily_on = today;
  if found is null then
    insert into public.threads (topic, title, body, daily_on, created_at, last_at)
    select topic, title, '今日のお題です。ひとことだけでも、気軽に書いてください。', today, today::timestamp at time zone 'Asia/Tokyo', today::timestamp at time zone 'Asia/Tokyo'
    from public.daily_prompts where position = (today - date '1970-01-01') % (select count(*) from public.daily_prompts)
    on conflict (daily_on) do nothing;
    select id into found from public.threads where daily_on = today;
  end if;
  return found;
end $$;

-- スレッドの写真。許可前は、作った本人と運営だけに返す
create function thread_photo(target_thread uuid) returns text
language sql stable security definer set search_path = '' as $$
  select photo_path from public.threads
  where id = target_thread and (public.is_admin() or (public.can_see(author_id) and (photo_approved or author_id = (select auth.uid()))))
$$;

create function review_thread_photo(target_thread uuid, seen_path text, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if approve then update public.threads set photo_approved = true where id = target_thread and photo_path = seen_path;
  else update public.threads set photo_path = null where id = target_thread and photo_path = seen_path;
  end if;
end $$;

-- 返信の写真。許可前は、書いた本人と運営だけに返す
create function post_photos(target_thread uuid) returns table (post_id bigint, photo_path text, photo_approved boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.photo_path, r.photo_approved from public.posts r join public.threads t on t.id = r.thread_id
  where r.thread_id = target_thread and r.photo_path is not null
    and (public.is_admin() or (public.can_see_thread(t.author_id, t.daily_on) and public.can_see(r.author_id) and (r.photo_approved or r.author_id = (select auth.uid()))))
$$;

create function review_post_photo(target_post bigint, seen_path text, approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if approve then update public.posts set photo_approved = true where id = target_post and photo_path = seen_path;
  else update public.posts set photo_path = null where id = target_post and photo_path = seen_path;
  end if;
end $$;

-- 運営の確認を待っている写真
create function pending_photos() returns table (kind text, id text, photo_path text, nickname text, title text)
language sql stable security definer set search_path = '' as $$
  select 'icon', p.id::text, p.photo_path, p.nickname, '' from public.profiles p where p.photo_path is not null and not p.photo_approved and public.is_admin()
  union all
  select 'thread', t.id::text, t.photo_path, p.nickname, t.title from public.threads t join public.profiles p on p.id = t.author_id
  where t.photo_path is not null and not t.photo_approved and public.is_admin()
  union all
  select 'post', r.id::text, r.photo_path, p.nickname, r.body from public.posts r join public.profiles p on p.id = r.author_id
  where r.photo_path is not null and not r.photo_approved and public.is_admin()
$$;

-- スレッドを書いた人と返信した人の、表示してよい情報
create function thread_authors(target_thread uuid)
returns table (id uuid, nickname text, avatar text, photo_path text, bio text, topics text[], prefecture text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.avatar, case when p.photo_approved then p.photo_path end, p.bio, p.topics, p.prefecture
  from public.profiles p
  where p.id in (select author_id from public.threads where threads.id = target_thread union select author_id from public.posts where thread_id = target_thread)
    and public.can_see(p.id)
$$;

create function count_replies() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.threads set reply_count = reply_count + 1, last_at = new.created_at where id = new.thread_id;
  else
    update public.threads set reply_count = reply_count - 1 where id = old.thread_id;
  end if;
  return null;
end $$;
create trigger posts_count after insert or delete on posts for each row execute function count_replies();

create function limit_threads() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.author_id::text, 1));
  if (select count(*) from public.threads where author_id = new.author_id
      and created_at >= date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo') >= 5 then
    raise exception 'too many threads today' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger threads_limit before insert on threads for each row execute function limit_threads();


-- トークを申し込める相手か。凍結、ブロック、前に話した人、もう申し込んだ人、返事を待っている人を除く
create function is_new_partner(member uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select member <> (select auth.uid()) and public.can_see(member)
    and not exists (select 1 from public.talks t where t.user_a = least(member, (select auth.uid())) and t.user_b = greatest(member, (select auth.uid())))
    and not exists (select 1 from public.talk_requests r where r.from_id = (select auth.uid()) and r.to_id = member)
    and not exists (select 1 from public.talk_requests r where r.from_id = member and r.to_id = (select auth.uid()) and r.status = 'pending' and r.created_at > now() - interval '7 days')
$$;

-- 都道府県と趣味でさがす。null はすべて
create function search_members(wanted_prefecture text, wanted_topic text, max_rows integer)
returns table (id uuid, nickname text, avatar text, photo_path text, bio text, topics text[], prefecture text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.avatar, case when p.photo_approved then p.photo_path end, p.bio, p.topics, p.prefecture
  from public.profiles p
  where (wanted_prefecture is null or p.prefecture = wanted_prefecture)
    and (wanted_topic is null or p.topics @> array[wanted_topic])
    and public.is_new_partner(p.id)
  order by p.id
  limit least(greatest(max_rows, 1), 201)
$$;

-- 自分の申し込み。送った側には、断られても期限の7日までは返事待ちとして返す
create function my_requests()
returns table (request_id uuid, incoming boolean, topic text, requested_at timestamptz, id uuid, nickname text, avatar text, photo_path text, bio text, topics text[], prefecture text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.to_id = (select auth.uid()), r.topic, r.created_at, p.id, p.nickname, p.avatar, case when p.photo_approved then p.photo_path end, p.bio, p.topics, p.prefecture
  from public.talk_requests r
  join public.profiles p on p.id = case when r.to_id = (select auth.uid()) then r.from_id else r.to_id end
  join public.accounts a on a.id = p.id
  where public.is_verified_member() and r.created_at > now() - interval '7 days' and a.status = 'active'
    and (
      (r.to_id = (select auth.uid()) and r.status = 'pending' and public.can_see(r.from_id))
      or (r.from_id = (select auth.uid()) and r.status in ('pending', 'declined')
        and not exists (select 1 from public.blocks b where b.from_id = r.from_id and b.to_id = r.to_id))
    )
  order by r.created_at desc
$$;

-- トークを申し込む。相手が OK するまで始まらない。返事を待てるのは一度に10人まで
create function request_talk(target uuid, wanted text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  used integer;
  request_id uuid;
begin
  if not public.is_verified_member() or not exists (select 1 from public.profiles where id = me)
    or not exists (select 1 from public.profiles where id = target) or not public.is_new_partner(target) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.daily_usage as u (member_id, date, talks) values (me, (now() at time zone 'Asia/Tokyo')::date, 1)
  on conflict (member_id, date) do update set talks = u.talks + 1 returning u.talks into used;
  if used > 3 and not public.is_premium(me) then raise exception 'talk limit' using errcode = 'P0001'; end if;
  if (select count(*) from public.my_requests() where not incoming) >= 10 then raise exception 'too many requests' using errcode = 'P0001'; end if;
  insert into public.talk_requests (from_id, to_id, topic) values (me, target, wanted) returning id into request_id;
  update public.accounts set talk_count = talk_count + 1 where id = me;
  return request_id;
end $$;

-- 届いた申し込みに返事をする。OK ならトークの id、断ったら null を返す
create function answer_request(target_request uuid, accept boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  request public.talk_requests;
  talk_id uuid;
begin
  select * into request from public.talk_requests
  where id = target_request and to_id = me and status = 'pending' and created_at > now() - interval '7 days'
  for update;
  if request.id is null or not public.can_see(request.from_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.talk_requests set status = case when accept then 'accepted' else 'declined' end where id = request.id;
  if not accept then return null; end if;
  insert into public.talks (topic, user_a, user_b) values (request.topic, least(me, request.from_id), greatest(me, request.from_id)) returning id into talk_id;
  update public.accounts set talk_count = talk_count + 1 where id = me;
  return talk_id;
end $$;

create function cancel_request(target_request uuid) returns void
language sql security definer set search_path = '' as $$
  update public.talk_requests set status = 'cancelled' where id = target_request and from_id = (select auth.uid()) and status in ('pending', 'declined')
$$;

create function end_talk(target_talk uuid) returns void
language sql security definer set search_path = '' as $$
  update public.talks set closed_at = coalesce(closed_at, now()) where id = target_talk and (select auth.uid()) in (user_a, user_b)
$$;

-- 未読を既読にする。相手の新しい発言がなければ何も変えず、false を返す
create function mark_read(target_talk uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  update public.talks t set
    a_read_at = case when t.user_a = me then clock_timestamp() else t.a_read_at end,
    b_read_at = case when t.user_b = me then clock_timestamp() else t.b_read_at end
  where t.id = target_talk and me in (t.user_a, t.user_b) and exists (
    select 1 from public.messages m where m.talk_id = t.id and m.sender_id <> me
      and m.created_at > coalesce(case when t.user_a = me then t.a_read_at else t.b_read_at end, '-infinity'));
  return found;
end $$;

-- いま話している相手のプロフィールと、最後の発言、未読の数
create function talk_partners()
returns table (talk_id uuid, topic text, started_at timestamptz, id uuid, nickname text, avatar text, photo_path text, bio text, topics text[], prefecture text, last_id bigint, last_sender uuid, last_body text, last_at timestamptz, unread integer)
language sql stable security definer set search_path = '' as $$
  select m.id, m.topic, m.created_at, p.id, p.nickname, p.avatar, case when p.photo_approved then p.photo_path end, p.bio, p.topics, p.prefecture,
    l.id, l.sender_id, l.body, l.created_at,
    (select count(*)::integer from public.messages u where u.talk_id = m.id and u.sender_id = p.id
      and u.created_at > coalesce(case when m.user_a = (select auth.uid()) then m.a_read_at else m.b_read_at end, '-infinity'))
  from public.talks m
  join public.profiles p on p.id = case when m.user_a = (select auth.uid()) then m.user_b else m.user_a end
  join public.accounts a on a.id = p.id
  left join lateral (select * from public.messages x where x.talk_id = m.id order by x.id desc limit 1) l on true
  where (select auth.uid()) in (m.user_a, m.user_b) and m.closed_at is null and a.status = 'active' and public.is_verified_member()
  order by coalesce(l.created_at, m.created_at) desc
$$;

create function blocked_members()
returns table (id uuid, nickname text, avatar text, photo_path text, bio text, topics text[], prefecture text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nickname, p.avatar, case when p.photo_approved then p.photo_path end, p.bio, p.topics, p.prefecture
  from public.blocks b join public.profiles p on p.id = b.to_id
  where b.from_id = (select auth.uid()) and public.is_verified_member()
  order by b.created_at desc
$$;

-- 通報する。投稿の文章は、書きかえられないようサーバー側で写す
create function send_report(target uuid, why text, note text default '', target_thread uuid default null, target_post bigint default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  copied text;
begin
  if not public.is_verified_member() or target = me or not exists (select 1 from public.profiles where id = target) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if target_post is not null then
    select body into copied from public.posts where id = target_post and thread_id = target_thread and author_id = target;
  elsif target_thread is not null then
    select title || E'\n' || body into copied from public.threads where id = target_thread and author_id = target;
  end if;
  if target_thread is not null and copied is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if (select count(*) from public.reports where reporter_id = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too many reports' using errcode = 'P0001';
  end if;
  insert into public.reports (reporter_id, target_id, reason, detail, thread_id, post_id, quote)
  values (me, target, why, left(btrim(note), 500), target_thread, target_post, copied);
end $$;

-- ---- 運営の操作 ----

create function resolve_report(target_report uuid, result report_status) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  if not public.is_admin() or result = 'open' then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into r from public.reports where id = target_report for update;
  if r.id is null or (result = 'removed' and r.quote is null) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.reports set status = result where id = r.id;
  if result in ('removed', 'suspended') and r.quote is not null then
    if r.post_id is not null then delete from public.posts where id = r.post_id;
    -- 返信への通報で、返信だけが先に消えていた場合は、スレッドまで消さない
    elsif r.thread_id is not null and exists (select 1 from public.threads where id = r.thread_id and author_id = r.target_id and title || E'\n' || body = r.quote) then
      delete from public.threads where id = r.thread_id;
    end if;
  end if;
  if result = 'suspended' then update public.accounts set status = 'suspended' where id = r.target_id and role <> 'admin'; end if;
end $$;

-- 会員の一覧。プロフィール登録の途中の人は nickname が空
create function admin_members(search text, wanted_status text, search_topics text[], page_no integer)
returns table (id uuid, nickname text, avatar text, photo_path text, photo_approved boolean, bio text, topics text[], prefecture text, status account_status, created_at timestamptz, report_count bigint, total bigint)
language sql stable security definer set search_path = '' as $$
  select a.id, p.nickname, p.avatar, p.photo_path, coalesce(p.photo_approved, false), coalesce(p.bio, ''), coalesce(p.topics, '{}'), p.prefecture, a.status, a.created_at,
    (select count(*) from public.reports r where r.target_id = a.id), count(*) over ()
  from public.accounts a left join public.profiles p on p.id = a.id
  where public.is_admin() and a.role = 'member'
    and (wanted_status = 'all' or a.status::text = wanted_status)
    and (search = '' or strpos(p.nickname, search) > 0 or a.id::text = search or p.topics && search_topics)
  order by a.created_at desc, a.id
  limit 20 offset greatest(page_no, 0) * 20
$$;

create function admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object(
    'members', (select count(*) from public.accounts where role = 'member'),
    'activeMembers', (select count(*) from public.accounts where role = 'member' and status = 'active'),
    'newThisMonth', (select count(*) from public.accounts where role = 'member' and created_at >= date_trunc('month', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo'),
    'campaign', public.is_campaign(),
    'premiumMembers', (select count(*) from public.subscriptions where current_period_end > now()),
    'pendingPhotos', (select count(*) from public.pending_photos()),
    'talks', (select count(*) from public.talks where closed_at is null),
    'openReports', (select count(*) from public.reports where status = 'open')
  );
end $$;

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
  update public.talk_requests set status = 'declined'
  where status = 'pending' and ((from_id = new.from_id and to_id = new.to_id) or (from_id = new.to_id and to_id = new.from_id));
  return new;
end $$;
create trigger blocks_close_talk after insert on blocks for each row execute function close_talk_on_block();

-- 登録の受付。はじめは閉じている。invite_code を入れると招待コードを知っている人だけ、is_open を true にすると誰でも登録できる
create table registration (
  only_row boolean primary key default true check (only_row),
  is_open boolean not null default false,
  invite_code text check (char_length(invite_code) >= 8)
);
insert into registration default values;

create function create_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.registration where is_open or invite_code = new.raw_user_meta_data ->> 'invite_code') then
    raise exception 'registration closed' using errcode = 'P0001';
  end if;
  insert into public.accounts (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function create_account();

-- 生年月日の自己申告。1人1回だけで、18歳未満と答えた人があとから書き直すことはできない
create function declare_age(birth date) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  account public.accounts;
begin
  select * into account from public.accounts where id = auth.uid() for update;
  if account.id is null or account.status <> 'active' or account.age_verified_at is not null then raise exception 'not allowed' using errcode = '42501'; end if;
  if account.birthdate is not null then return false; end if;
  if birth is null or birth < date '1900-01-01' or birth > today then raise exception 'invalid date' using errcode = 'P0001'; end if;
  update public.accounts set birthdate = birth, age_verified_at = case when birth <= (today - interval '18 years')::date then now() end where id = account.id;
  return birth <= (today - interval '18 years')::date;
end $$;

-- 退会。凍結された人は、消して登録し直せないよう退会できない。関連データは外部キーの on delete cascade で消える
create function withdraw() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select id from public.accounts where id = (select auth.uid()) and status = 'active' and role = 'member')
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
alter table talk_requests enable row level security;
alter table talks enable row level security;
alter table messages enable row level security;
alter table blocks enable row level security;
alter table campaign enable row level security;
alter table registration enable row level security;
alter table daily_prompts enable row level security;
alter table subscriptions enable row level security;
alter table daily_usage enable row level security;
alter table threads enable row level security;
alter table posts enable row level security;
alter table favorites enable row level security;
alter table reports enable row level security;
alter table ads enable row level security;
alter table ad_daily_stats enable row level security;

-- 既定の権限をいったん外し、必要なものだけ与える
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function is_admin, is_verified_member, plain_text, has_contact, has_solicitation, can_see, can_see_thread, is_campaign, list_threads, thread_photo, thread_authors, review_thread_photo, post_photos, review_post_photo, pending_photos, can_chat, search_members, my_requests, request_talk, answer_request, cancel_request, end_talk, mark_read, talk_partners, is_new_partner, blocked_members, send_report, daily_thread, declare_age, resolve_report, admin_members, admin_overview, review_photo, withdraw, record_ad_event to authenticated;

grant select on accounts, profiles, talks, messages, blocks, subscriptions, daily_usage, favorites, reports, ads, ad_daily_stats to authenticated;
-- 許可前の写真の場所が漏れないよう、threads と posts の photo_path は直接読ませない
grant select (id, thread_id, author_id, body, created_at) on posts to authenticated;
grant select (id, topic, title, body, author_id, daily_on, reply_count, created_at, last_at) on threads to authenticated;
grant update (status) on accounts to authenticated;
grant insert (id, nickname, avatar, photo_path, bio, topics, prefecture), update (nickname, avatar, photo_path, bio, topics, prefecture) on profiles to authenticated;
grant insert (talk_id, sender_id, body) on messages to authenticated;
grant insert (from_id, to_id), delete on blocks to authenticated;
grant insert (topic, title, body, photo_path, author_id), delete on threads to authenticated;
grant insert (thread_id, author_id, body, photo_path), delete on posts to authenticated;
grant insert (member_id, thread_id), delete on favorites to authenticated;
grant insert, update on ads to authenticated;

create policy accounts_read on accounts for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
create policy accounts_admin_update on accounts for update to authenticated using ((select is_admin()) and role <> 'admin') with check ((select is_admin()));

create policy profiles_read on profiles for select to authenticated using (id = (select auth.uid()) or (select is_admin()));
-- 写真は、自分のフォルダに置いたものだけを使える
create policy profiles_insert on profiles for insert to authenticated with check (id = (select auth.uid()) and (select is_verified_member()) and (photo_path is null or photo_path like (select auth.uid())::text || '/%'));
create policy profiles_update on profiles for update to authenticated using (id = (select auth.uid()) and (select is_verified_member())) with check (id = (select auth.uid()) and (photo_path is null or photo_path like (select auth.uid())::text || '/%'));

create policy talks_read on talks for select to authenticated using ((select auth.uid()) in (user_a, user_b) or (select is_admin()));

create policy messages_read on messages for select to authenticated using (can_chat(talk_id));
create policy messages_send on messages for insert to authenticated with check (sender_id = (select auth.uid()) and can_chat(talk_id));

create policy blocks_read on blocks for select to authenticated using (from_id = (select auth.uid()));
create policy blocks_insert on blocks for insert to authenticated with check (from_id = (select auth.uid()));
create policy blocks_delete on blocks for delete to authenticated using (from_id = (select auth.uid()));

create policy subscriptions_read on subscriptions for select to authenticated using (member_id = (select auth.uid()) or (select is_admin()));
create policy daily_usage_read on daily_usage for select to authenticated using (member_id = (select auth.uid()));

create policy threads_read on threads for select to authenticated using (can_see_thread(author_id, daily_on) or (select is_admin()));
create policy threads_insert on threads for insert to authenticated with check (author_id = (select auth.uid()) and (select is_verified_member()) and (photo_path is null or photo_path like (select auth.uid())::text || '/%'));
create policy threads_delete on threads for delete to authenticated using ((author_id = (select auth.uid()) and (select is_verified_member())) or (select is_admin()));

create policy posts_read on posts for select to authenticated using ((can_see(author_id) and exists (select 1 from threads t where t.id = thread_id)) or (select is_admin()));
create policy posts_insert on posts for insert to authenticated with check (author_id = (select auth.uid()) and (select is_verified_member()) and (photo_path is null or photo_path like (select auth.uid())::text || '/%') and exists (select 1 from threads t where t.id = thread_id));
create policy posts_delete on posts for delete to authenticated using ((author_id = (select auth.uid()) and (select is_verified_member())) or (select is_admin()));

create policy favorites_read on favorites for select to authenticated using (member_id = (select auth.uid()));
create policy favorites_insert on favorites for insert to authenticated with check (member_id = (select auth.uid()) and exists (select 1 from threads t where t.id = thread_id));
create policy favorites_delete on favorites for delete to authenticated using (member_id = (select auth.uid()));

create policy reports_admin_read on reports for select to authenticated using ((select is_admin()));

create policy ads_read on ads for select to authenticated using (status = 'active' or (select is_admin()));
create policy ads_admin_insert on ads for insert to authenticated with check ((select is_admin()));
create policy ads_admin_update on ads for update to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy ad_stats_admin_read on ad_daily_stats for select to authenticated using ((select is_admin()));
