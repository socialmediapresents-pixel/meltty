import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { dailyThread } from "@/lib/daily";
import { BOARD_OK, CONTACTS, HARMLESS, SOLICITATIONS } from "./contact-samples";

/** 将来の Supabase 用 SQL を、組み込みの PostgreSQL で実際に動かして確かめる */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [HANA, KEN, TARO, MINOR, ADMIN] = [id(900001), id(900002), id(900003), id(900004), id(900005)] as [string, string, string, string, string];
let db: PGlite;
let freeByDefault: unknown[];

/** ログイン中の会員として実行する（Supabase の authenticated ロールと同じ条件） */
async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [user]);
    await tx.exec("set local role authenticated");
    return (await tx.query<T>(sql, params)).rows;
  });
}

/** from が申し込み、to が OK する。トークの id を返す */
async function talk(from: string, to: string, topic = "music") {
  const [{ r }] = await as<{ r: string }>(from, "select request_talk($1, $2) r", [to, topic]) as [{ r: string }];
  return (await as<{ t: string }>(to, "select answer_request($1, true) t", [r]))[0]!.t;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create table auth.sessions (id int, created_at timestamptz, updated_at timestamptz, refreshed_at timestamp);
    create table auth.audit_log_entries (created_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/0001_init.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/0005_contact.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/0006_retention.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("../supabase/migrations/0007_open_registration.sql", import.meta.url), "utf8"));
  expect((await db.query("select needs_invite() n")).rows).toEqual([{ n: true }]);
  freeByDefault = (await db.query("select goal, ended_at from campaign")).rows;
  await db.exec("update campaign set goal = 1000"); // 回数の上限も確かめるため、有料プランがある状態で試す
  await expect(db.query("insert into auth.users values ($1)", [TARO])).rejects.toThrow("registration closed"); // はじめは誰も登録できない
  await db.exec("update registration set invite_code = 'koiro-test'");
  await expect(db.query("insert into auth.users values ($1, '{\"invite_code\": \"wrong\"}')", [TARO])).rejects.toThrow("registration closed");
  await db.query("insert into auth.users values ($1, '{\"invite_code\": \"koiro-test\"}')", [TARO]);
  await db.exec(`
    update registration set is_open = true;
    insert into auth.users select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 50000) n;
    insert into auth.users values ('${HANA}'), ('${KEN}'), ('${MINOR}'), ('${ADMIN}');
    update accounts set birthdate = date '1975-01-01' + (right(id::text, 5)::int % 10000), age_verified_at = now(), created_at = now() - interval '3 months';
    update accounts set birthdate = '1995-01-01' where id in ('${HANA}', '${KEN}', '${TARO}');
    update accounts set birthdate = current_date - interval '17 years', age_verified_at = null where id = '${MINOR}';
    update accounts set role = 'admin' where id = '${ADMIN}';
    insert into profiles (id, nickname, avatar) select id, '会員', 'cat' from accounts where id not in ('${HANA}', '${KEN}', '${TARO}', '${MINOR}', '${ADMIN}');
    insert into profiles (id, nickname, avatar) values ('${HANA}', 'はな', 'moon'), ('${KEN}', 'けん', 'cat'), ('${TARO}', 'たろう', 'dog');
    analyze;
  `);
}, 60_000); // 5万人分の登録で、連絡先の判定が10万回動くため
afterAll(() => db.close());

describe("Supabase 用スキーマ", () => {
  it("問い合わせ先は、ログインしていない人にも見えるが、招待コードは見えない", async () => {
    const guest = (sql: string) => db.transaction(async (tx) => { await tx.exec("set local role anon"); return (await tx.query(sql)).rows; });
    expect(await guest("select contact_email() c, needs_invite() n")).toEqual([{ c: null, n: false }]);
    await expect(db.exec("update registration set contact_email = 'だめ'")).rejects.toThrow("check constraint");
    await db.exec("update registration set contact_email = 'help@example.com'");
    expect(await guest("select contact_email() c")).toEqual([{ c: "help@example.com" }]);
    await expect(guest("select * from registration")).rejects.toThrow("permission denied");
    await expect(as(TARO, "select * from registration")).rejects.toThrow("permission denied");
  });

  it("申し込んで相手がOKした2人だけが会話できる", async () => {
    await talk(TARO, id(10));
    const [partner] = await as(TARO, "select * from talk_partners()");
    expect(Object.keys(partner!).sort()).toEqual(["avatar", "bio", "id", "last_at", "last_body", "last_id", "last_sender", "nickname", "photo_path", "prefecture", "started_at", "talk_id", "topic", "topics", "unread"]);
    const talkId = await talk(HANA, KEN, "movie");
    const send = (from: string, sender = from, body = "こんにちは") => as(from, "insert into messages (talk_id, sender_id, body) values ($1, $2, $3)", [talkId, sender, body]);
    await send(KEN);
    await expect(send(TARO)).rejects.toThrow();
    await expect(send(KEN, HANA)).rejects.toThrow();
    for (const body of CONTACTS) await expect(send(KEN, KEN, body), body).rejects.toThrow("check constraint");
    for (const body of HARMLESS) await send(KEN, KEN, body);
    expect(await as(HANA, "select * from messages")).toHaveLength(1 + HARMLESS.length);
    expect(await as(TARO, "select * from messages")).toHaveLength(0);
    expect((await as(HANA, "select * from talk_partners()"))[0]).toMatchObject({ nickname: "けん", topic: "movie" });

    // 写真は、運営が許可するまで相手に返らない。差し替えると確認待ちに戻る
    const seen = async () => (await as<{ photo_path: string | null }>(HANA, "select * from talk_partners()"))[0]!.photo_path;
    await as(KEN, `update profiles set photo_path = '${KEN}/a.jpg' where id = $1`, [KEN]);
    expect(await seen()).toBeNull();
    await expect(as(KEN, "update profiles set photo_approved = true where id = $1", [KEN])).rejects.toThrow();
    await expect(as(KEN, `select review_photo($1, '${KEN}/a.jpg', true)`, [KEN])).rejects.toThrow();
    await as(ADMIN, "select review_photo($1, 'old.jpg', true)", [KEN]);
    expect(await seen()).toBeNull();
    await as(ADMIN, `select review_photo($1, '${KEN}/a.jpg', true)`, [KEN]);
    expect(await seen()).toBe(`${KEN}/a.jpg`);
    await as(KEN, `update profiles set photo_path = '${KEN}/b.jpg' where id = $1`, [KEN]);
    expect(await seen()).toBeNull();

    await as(HANA, "insert into blocks (from_id, to_id) values ($1, $2)", [HANA, KEN]);
    await expect(send(KEN)).rejects.toThrow();
    expect(await as(KEN, "select * from talk_partners()")).toHaveLength(0);
    // 一度話した人には、もう申し込めない
    for (const [from, to] of [[HANA, KEN], [KEN, HANA]]) await expect(as(from!, "select request_talk($1, 'movie')", [to])).rejects.toThrow("not allowed");
  });

  it("トークを終えると、どちらからも送れなくなる", async () => {
    const [{ talk_id }] = await as<{ talk_id: string }>(TARO, "select talk_id from talk_partners()") as [{ talk_id: string }];
    await as(KEN, "select end_talk($1)", [talk_id]);
    expect(await as(TARO, "select * from talk_partners()")).toHaveLength(1);
    await as(TARO, "select end_talk($1)", [talk_id]);
    await expect(as(TARO, "insert into messages (talk_id, sender_id, body) values ($1, $2, 'a')", [talk_id, TARO])).rejects.toThrow();
  });

  it("OKできるのは申し込まれた人だけで、断られたことは申し込んだ人に分からない", async () => {
    const [A, B, C, D] = [id(500), id(501), id(502), id(503)] as [string, string, string, string];
    const ask = async (from: string, to: string) => (await as<{ r: string }>(from, "select request_talk($1, 'food') r", [to]))[0]!.r;
    const mine = (who: string) => as<{ id: string; incoming: boolean }>(who, "select id, incoming from my_requests()");
    const request = await ask(A, B);
    expect([await mine(A), await mine(B), await mine(C)]).toEqual([[{ id: B, incoming: false }], [{ id: A, incoming: true }], []]);
    for (const who of [A, C]) await expect(as(who, "select answer_request($1, true)", [request])).rejects.toThrow("not allowed");
    await expect(ask(B, A)).rejects.toThrow("not allowed");
    await expect(as(A, "select status from talk_requests")).rejects.toThrow("permission denied");
    await expect(ask(A, MINOR)).rejects.toThrow("not allowed");
    await as(B, "select answer_request($1, false)", [request]);
    expect([await mine(A), await mine(B)]).toEqual([[{ id: B, incoming: false }], []]);
    await expect(as(B, "select answer_request($1, true)", [request])).rejects.toThrow("not allowed");
    expect(await as(A, "select * from talk_partners()")).toHaveLength(0);
    // ブロックされても、返事待ちに見えたまま
    const blocked = await ask(A, C);
    await as(C, "insert into blocks (from_id, to_id) values ($1, $2)", [C, A]);
    expect(await mine(A)).toHaveLength(2);
    await expect(as(C, "select answer_request($1, true)", [blocked])).rejects.toThrow("not allowed");
    // 取り消しと期限
    await as(A, "select cancel_request($1)", [request]);
    expect(await mine(A)).toEqual([{ id: C, incoming: false }]);
    await expect(ask(A, B)).rejects.toThrow("not allowed");
    const late = await ask(A, D);
    await db.query("update talk_requests set created_at = now() - interval '7 days' where id = $1", [late]);
    expect(await mine(D)).toHaveLength(0);
    await expect(as(D, "select answer_request($1, true)", [late])).rejects.toThrow("not allowed");
  });

  it("返事を待てるのは一度に10人まで", async () => {
    const ME = id(600);
    await db.query("insert into subscriptions values ($1, 'sub_600', now() + interval '1 month')", [ME]);
    for (let i = 1; i <= 10; i++) await as(ME, "select request_talk($1, 'music')", [id(600 + i)]);
    await expect(as(ME, "select request_talk($1, 'music')", [id(611)])).rejects.toThrow("too many requests");
    expect(await as(ME, "select talks from daily_usage")).toEqual([{ talks: 10 }]);
  });

  it("掲示板：募集や連絡先は書けず、他人の投稿は消せず、ブロックした人の投稿は見えない", async () => {
    const create = async (who: string, title: string, author = who) => (await as<{ id: string }>(who, "insert into threads (topic, title, body, author_id) values ('chat', $1, 'どうぞ', $2) returning id", [title, author]))[0]!.id;
    for (const title of [...SOLICITATIONS, "LINE教えて"]) await expect(create(TARO, title), title).rejects.toThrow("check constraint");
    await expect(create(TARO, "なりすまし", HANA)).rejects.toThrow();
    await expect(create(MINOR, "こんにちは")).rejects.toThrow();
    const ids: string[] = [];
    for (const title of BOARD_OK) ids.push(await create(TARO, title));
    await expect(create(TARO, "6個目")).rejects.toThrow("too many");

    const post = (who: string, body: string) => as(who, "insert into posts (thread_id, author_id, body) values ($1, $2, $3)", [ids[0], who, body]);
    await post(KEN, "いいですね");
    await post(TARO, "ありがとう");
    await expect(post(KEN, "090-1234-5678")).rejects.toThrow("check constraint");
    await as(KEN, "insert into favorites (member_id, thread_id) values ($1, $2)", [KEN, ids[1]]);
    expect((await as(KEN, "select * from list_threads('popular')"))[0]).toMatchObject({ id: ids[0], reply_count: 2 });
    expect(await as(KEN, "select * from list_threads('favorite')")).toHaveLength(1);
    expect(await as(KEN, "select * from list_threads('newest', '猫')")).toHaveLength(1);
    expect(await as(KEN, "select * from thread_authors($1)", [ids[0]])).toHaveLength(2);
    expect(await as(MINOR, "select * from list_threads('newest')")).toHaveLength(0);

    const seen = async (who: string) => (await as<{ p: string | null }>(who, "select thread_photo($1) p", [photoId]))[0]!.p;
    const [{ id: photoId }] = await as<{ id: string }>(KEN, `insert into threads (topic, title, body, author_id, photo_path) values ('pet', '写真つき', 'どうぞ', $1, '${KEN}/c.jpg') returning id`, [KEN]) as [{ id: string }];
    expect([await seen(KEN), await seen(TARO), await seen(ADMIN)]).toEqual([`${KEN}/c.jpg`, null, `${KEN}/c.jpg`]);
    await expect(as(TARO, "select photo_path from threads")).rejects.toThrow("permission denied");
    await expect(as(TARO, `select review_thread_photo($1, '${KEN}/c.jpg', true)`, [photoId])).rejects.toThrow("not allowed");
    expect(await as(TARO, "select * from pending_photos()")).toHaveLength(0);
    expect(await as(ADMIN, "select * from pending_photos() where kind = 'thread'")).toMatchObject([{ id: photoId, title: "写真つき" }]);
    await as(ADMIN, `select review_thread_photo($1, '${KEN}/c.jpg', true)`, [photoId]);
    expect(await seen(TARO)).toBe(`${KEN}/c.jpg`);
    expect((await as(TARO, "select * from list_threads('newest', '写真つき')"))[0]).toMatchObject({ photo_path: `${KEN}/c.jpg` });

    const [{ id: postId }] = await as<{ id: string }>(TARO, `insert into posts (thread_id, author_id, body, photo_path) values ($1, $2, '返信の写真', '${TARO}/d.jpg') returning id`, [photoId, TARO]) as [{ id: string }];
    const replies = async (who: string) => (await as(who, "select * from post_photos($1)", [photoId])).length;
    expect([await replies(TARO), await replies(KEN), await replies(ADMIN)]).toEqual([1, 0, 1]);
    await expect(as(KEN, "select photo_path from posts")).rejects.toThrow("permission denied");
    await expect(as(TARO, `select review_post_photo($1, '${TARO}/d.jpg', true)`, [postId])).rejects.toThrow("not allowed");
    expect(await as(ADMIN, "select * from pending_photos() where kind = 'post'")).toMatchObject([{ id: String(postId), title: "返信の写真" }]);
    await as(ADMIN, `select review_post_photo($1, '${TARO}/d.jpg', true)`, [postId]);
    expect(await replies(KEN)).toBe(1);

    await as(TARO, "delete from threads where id = $1", [photoId]);
    expect(await seen(KEN)).toBe(`${KEN}/c.jpg`);
    await as(KEN, "delete from threads");
    await as(KEN, "delete from posts");
    expect((await as(TARO, "select * from list_threads('popular')"))[0]).toMatchObject({ reply_count: 1 });
    await as(KEN, "insert into blocks (from_id, to_id) values ($1, $2)", [KEN, TARO]);
    expect(await as(KEN, "select id from threads")).toHaveLength(0);
    await expect(post(KEN, "見えないはず")).rejects.toThrow();
    await as(ADMIN, "delete from threads where id = $1", [ids[0]]);
    expect(await as(TARO, "select id from threads")).toHaveLength(BOARD_OK.length - 1);
  });

  it("無料は1日にトーク3人・写真3枚まで。契約は自分では書き換えられない", async () => {
    const [ME] = [id(100)];
    let next = 1000;
    const talk = () => as(ME, "select request_talk($1, 'music')", [id(next++)]);
    const photo = async () => {
      const [t] = await as<{ id: string }>(ME, "insert into threads (topic, title, body, author_id, photo_path) values ('chat', 'a', 'a', $1, $2) returning id", [ME, `${ME}/x.jpg`]);
      await as(ME, "delete from threads where id = $1", [t!.id]);
    };
    for (let i = 0; i < 3; i++) { await talk(); await photo(); }
    await expect(talk()).rejects.toThrow("talk limit");
    await expect(photo()).rejects.toThrow("photo limit");
    expect(await as(ME, "select talks, photos from daily_usage")).toEqual([{ talks: 3, photos: 3 }]);
    await expect(as(ME, "insert into subscriptions values ($1, 'x', now() + interval '1 day')", [ME])).rejects.toThrow("permission denied");
    await expect(as(ME, "update daily_usage set talks = 0")).rejects.toThrow("permission denied");
    await db.query("insert into subscriptions values ($1, 'sub_1', now() + interval '1 month')", [ME]);
    await talk();
    await photo();
    await db.query("update subscriptions set current_period_end = now() - interval '1 minute'");
    await expect(talk()).rejects.toThrow("talk limit");
  });

  it("都道府県と趣味でさがして話せる。5万人いても短時間で返る", async () => {
    const [ME, OSAKA, OTHER] = [id(200), id(201), id(202)];
    const search = (prefecture: string | null, topic: string | null) => as<{ id: string }>(ME, "select * from search_members($1, $2, 20)", [prefecture, topic]);
    await as(OSAKA, "update profiles set prefecture = '大阪府', topics = '{music}' where id = $1", [OSAKA]);
    await as(OTHER, "update profiles set prefecture = '大阪府', topics = '{food}' where id = $1", [OTHER]);
    await expect(as(OTHER, "update profiles set prefecture = '大阪市北区' where id = $1", [OTHER])).rejects.toThrow("check constraint");
    expect((await search("大阪府", null)).map((m) => m.id)).toEqual([OSAKA, OTHER]);
    expect(Object.keys((await search("大阪府", "music"))[0]!).sort()).toEqual(["avatar", "bio", "id", "nickname", "photo_path", "prefecture", "topics"]);
    expect(await as(MINOR, "select * from search_members(null, null, 20)")).toHaveLength(0);
    const started = performance.now();
    expect(await search(null, null)).toHaveLength(20);
    const elapsed = performance.now() - started;
    console.info(`会員さがし: ${elapsed.toFixed(0)}ms / 50,000人`);
    expect(elapsed).toBeLessThan(1000);

    const start = (target: string) => as<{ t: string }>(ME, "select request_talk($1, 'music') t", [target]);
    expect((await start(OSAKA))[0]!.t).toBeTruthy();
    await expect(start(OSAKA)).rejects.toThrow("not allowed");
    await expect(start(ME)).rejects.toThrow("not allowed");
    await expect(start(MINOR)).rejects.toThrow("not allowed");
    expect((await search("大阪府", null)).map((m) => m.id)).toEqual([OTHER]);
    await as(OTHER, "insert into blocks (from_id, to_id) values ($1, $2)", [OTHER, ME]);
    expect(await search("大阪府", null)).toHaveLength(0);
    await expect(start(OTHER)).rejects.toThrow("not allowed");
    await start(id(203));
    await start(id(204));
    await expect(start(id(205))).rejects.toThrow("talk limit");
    expect(await as(OSAKA, "select * from daily_usage")).toHaveLength(0);
  });

  it("登録から1か月は、契約がなくても上限がない", async () => {
    const ME = id(300);
    await db.query("update accounts set created_at = now() - interval '20 days' where id = $1", [ME]);
    let next = 2000;
    const talk = () => as(ME, "select request_talk($1, 'music')", [id(next++)]);
    for (let i = 0; i < 4; i++) await talk();
    await expect(as(ME, "update accounts set created_at = now() where id = $1", [ME])).rejects.toThrow("permission denied");
    await db.query("update accounts set created_at = now() - interval '40 days' where id = $1", [ME]);
    await expect(talk()).rejects.toThrow("talk limit");
  });

  it("今日のお題は運営だけが出せて、会員は読んで返信できる", async () => {
    await expect(as(TARO, "insert into threads (topic, title, body, daily_on) values ('chat', 'お題', 'どうぞ', '2027-01-01')")).rejects.toThrow("permission denied");
    await expect(as(TARO, "insert into threads (topic, title, body) values ('chat', 'お題', 'どうぞ')")).rejects.toThrow();
    const [daily] = (await db.query<{ id: string }>("insert into threads (topic, title, body, daily_on) values ('chat', '今日のお題です', 'どうぞ', '2027-01-01') returning id")).rows;
    expect(await as(TARO, "select daily_on from list_threads('newest', '今日のお題です')")).toHaveLength(1);
    await as(TARO, "insert into posts (thread_id, author_id, body) values ($1, $2, '書きました')", [daily!.id, TARO]);
    expect(await as(MINOR, "select id from threads")).toHaveLength(0);
    await as(TARO, "delete from threads where id = $1", [daily!.id]);
    expect(await as(TARO, "select id from threads where daily_on is not null")).toHaveLength(1);
    await expect(as(TARO, "update profiles set nickname = 'Koiro運営' where id = $1", [TARO])).rejects.toThrow("check constraint");
    await db.query("delete from threads where id = $1", [daily!.id]);
  });

  it("お題は、どちらの保存先でも同じ日に同じものが出る", async () => {
    const [today] = (await db.query<{ d: string }>("select ((now() at time zone 'Asia/Tokyo')::date)::text d")).rows;
    const [made] = await as<{ id: string }>(TARO, "select daily_thread() id");
    expect(await as(TARO, "select daily_thread() id")).toEqual([made]);
    expect(await as(MINOR, "select daily_thread() id")).toEqual([{ id: null }]);
    const { topic, title, body } = dailyThread(today!.d);
    expect(await as(TARO, "select topic, title, body from list_threads('newest', '', '{}', $1)", [made!.id])).toEqual([{ topic, title, body }]);
    const prompts = (await db.query("select topic, title from daily_prompts order by position")).rows;
    // 1970-01-01 から数えた日数で決まるので、28日分を比べれば全部になる
    expect(prompts).toEqual(prompts.map((_, i) => { const t = dailyThread(new Date(i * 86_400_000).toISOString().slice(0, 10)); return { topic: t.topic, title: t.title }; }));
    expect(prompts).toHaveLength(28);
    await db.query("delete from threads where id = $1", [made!.id]);
  });

  it("会員が目標の人数になると全員無料が終わり、終わるまでは上限がない", async () => {
    const ME = id(400);
    expect(freeByDefault).toEqual([{ goal: null, ended_at: null }]); // 何も設定しなければ、ずっと全員無料
    expect(await as(ME, "select is_campaign() c")).toEqual([{ c: false }]); // 5万人いるので、もう終わっている
    await db.query("update campaign set ended_at = null, goal = 100000");
    let next = 2000;
    const talk = () => as(ME, "select request_talk($1, 'music')", [id(next++)]);
    for (let i = 0; i < 4; i++) await talk();
    await expect(as(ME, "update campaign set goal = 1")).rejects.toThrow("permission denied");
    await db.query("update accounts set age_verified_at = now() where id = $1", [ME]);
    expect(await as(ME, "select is_campaign() c")).toEqual([{ c: true }]);
    await db.query("update campaign set goal = null");
    await db.query("update accounts set age_verified_at = now() where id = $1", [ME]);
    expect(await as(ME, "select is_campaign() c")).toEqual([{ c: true }]); // 5万人いても終わらない
    await db.query("update campaign set goal = 1000");
    await db.query("update accounts set age_verified_at = now() where id = $1", [ME]);
    expect(await as(ME, "select is_campaign() c")).toEqual([{ c: false }]);
    await expect(talk()).rejects.toThrow("talk limit");
  });

  it("年齢確認前の人は何もできず、自分で確認済みにもできない", async () => {
    await expect(as(MINOR, "select request_talk($1, 'movie')", [TARO])).rejects.toThrow("not allowed");
    await expect(as(MINOR, "update accounts set age_verified_at = now()")).rejects.toThrow();
    await expect(as(MINOR, "insert into profiles (id, nickname, avatar) values ($1, 'a', 'cat')", [MINOR])).rejects.toThrow();
  });

  it("一般会員は、他人の情報や管理情報に触れない", async () => {
    expect(await as(KEN, "select * from accounts")).toHaveLength(1);
    expect(await as(KEN, "select * from profiles")).toHaveLength(1);
    expect(await as(KEN, "select * from reports")).toHaveLength(0);
    await expect(as(KEN, "update accounts set role = 'admin'")).rejects.toThrow();
    await as(KEN, "update accounts set status = 'suspended'");
    expect((await db.query("select 1 from accounts where status = 'suspended'")).rows).toHaveLength(0);
    await expect(as(KEN, "insert into ads (placement, sponsor, title, cta, icon, start_date, end_date) values ('banner','a','a','a','gem', now(), now())")).rejects.toThrow();
  });

  it("管理者は通報を確認し、会員を停止できる", async () => {
    await as(TARO, "select send_report($1, 'dating')", [HANA]);
    expect(await as(ADMIN, "select * from reports")).toHaveLength(1);
    await as(ADMIN, "update accounts set status = 'suspended' where id = $1", [HANA]);
    await expect(as(HANA, "select request_talk($1, 'movie')", [TARO])).rejects.toThrow("not allowed");
  });

  it("広告の表示とクリックを日ごとに集計する", async () => {
    const [ad] = await as<{ id: string }>(ADMIN, "insert into ads (placement, sponsor, title, cta, icon, cpm, cpc, start_date, end_date) values ('banner','架空社','a','a','gem', 120, 15, current_date - 2, current_date + 2) returning id");
    for (const event of ["impression", "impression", "click"]) await as(KEN, "select record_ad_event($1, $2)", [ad!.id, event]);
    const [row] = await as<{ impressions: number; clicks: number; revenue: string }>(ADMIN, "select * from ad_daily_stats");
    expect(row).toMatchObject({ impressions: 2, clicks: 1 });
    expect(Number(row!.revenue)).toBeCloseTo(15.24);
    expect(await as(KEN, "select * from ad_daily_stats")).toHaveLength(0);
  });

  it("退会すると関連データが消える", async () => {
    await as(KEN, "select withdraw()");
    for (const sql of ["profiles where id = $1", "talk_requests where $1 in (from_id, to_id)", "talks where $1 in (user_a, user_b)", "messages where sender_id = $1"]) {
      expect((await db.query(`select 1 from ${sql}`, [KEN])).rows).toHaveLength(0);
    }
  });

  it("期間を過ぎた記録だけが消え、会員は自分では動かせない", async () => {
    const [young, waiting, adult] = [id(900011), id(900012), id(900013)];
    await db.exec(`
      insert into auth.users values ('${young}'), ('${waiting}'), ('${adult}');
      update accounts set birthdate = current_date - interval '16 years', created_at = now() - interval '29 days' where id = '${young}';
      update accounts set birthdate = current_date - interval '16 years' where id = '${waiting}';
      update accounts set created_at = now() - interval '1 year' where id = '${adult}';
      delete from reports;
      insert into reports (reporter_id, target_id, reason, detail) select '${waiting}', '${adult}', 'other', d from unnest(array['open', 'new', 'old']) d;
      update reports set status = 'dismissed' where detail <> 'open';
      alter table reports disable trigger reports_stamp;
      update reports set closed_at = now() - interval '366 days' where detail = 'old';
      update reports set created_at = now() - interval '3 years' where detail = 'open';
      alter table reports enable trigger reports_stamp;
      insert into auth.sessions values (1, now() - interval '1 year', now() - interval '1 year', now()), (2, now() - interval '1 year', now() - interval '91 days', null), (3, now(), now(), null);
    `);
    for (const user of [TARO, ADMIN]) await expect(as(user, "select purge_expired()")).rejects.toThrow("permission denied");
    const before = (await db.query<{ n: number }>("select count(*)::int n from accounts")).rows[0]!.n;
    await db.exec("select purge_expired()");
    expect((await db.query("select detail from reports order by 1")).rows).toEqual([{ detail: "new" }, { detail: "open" }]);
    expect((await db.query("select id from auth.sessions order by 1")).rows).toEqual([{ id: 1 }, { id: 3 }]);
    expect((await db.query<{ n: number }>("select count(*)::int n from accounts")).rows[0]!.n).toBe(before - 2); // 3か月前に登録した17歳の MINOR も消える
    expect((await db.query("select 1 from accounts where id = any($1)", [[young, MINOR]])).rows).toHaveLength(0);
  });

  it("新しい通報と確認待ちの写真を、運営の端末だけに知らせる", async () => {
    const sql = (name: string) => readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");
    // 通知を送る部品（pg_net）の代わりに、送るはずだった内容を表に残す
    await db.exec(`
      create role service_role; create schema net; create schema extensions;
      create table net.sent (body jsonb);
      create function net.http_post(url text, body jsonb, headers jsonb) returns void language sql as $$ insert into net.sent values (body) $$;
      create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(repeat('ab', n), 'hex') $$;
    `);
    await db.exec(sql("0003_push").replace(/create extension.*pg_net.*;/, ""));
    await db.exec(sql("0004_app_push"));
    await db.exec(sql("0008_staff_push"));
    const [STAFF_MEMBER, WRITER, OTHER] = [id(20), id(21), id(22)] as const;
    const key = ["B".repeat(87), "A".repeat(22)];
    const save = (user: string) => as(user, "select save_push($1, $2, $3)", [`https://web.push.apple.com/${user}`, ...key]);
    await db.exec(`update push_config set url = 'http://push', public_key = 'k'; update accounts set staff_alerts = true where id = '${STAFF_MEMBER}'`);
    for (const user of [ADMIN, STAFF_MEMBER, WRITER, OTHER]) await save(user);
    expect(await as(ADMIN, "select push_public_key() k")).toEqual([{ k: "k" }]);
    const sent = async (work: () => Promise<unknown>) => {
      await db.exec("delete from net.sent");
      await work();
      return (await db.query<{ body: { member: string; path: string } }>("select body from net.sent")).rows.map(({ body }) => [body.member, body.path]).sort();
    };
    const staff = (path: string) => [[STAFF_MEMBER, path], [ADMIN, path]];
    expect(await sent(() => db.query("insert into reports (reporter_id, target_id, reason) values ($1, $2, 'other')", [OTHER, WRITER]))).toEqual(staff("/admin/reports"));
    expect(await sent(() => db.query("update profiles set photo_path = $1 || '/a.jpg' where id = $1::text::uuid", [WRITER]))).toEqual(staff("/admin/photos"));
    expect(await sent(() => db.query("update profiles set photo_approved = true, bio = 'こんにちは' where id = $1", [WRITER]))).toEqual([]);
    expect(await sent(() => db.query("insert into threads (topic, title, body, author_id) values ('chat', '写真なし', 'こんにちは', $1)", [WRITER]))).toEqual([]);
    expect(await sent(() => db.query("insert into threads (topic, title, body, author_id, photo_path) values ('chat', '写真あり', 'こんにちは', $1::text::uuid, $1 || '/b.jpg')", [WRITER]))).toEqual(staff("/admin/photos"));
    await expect(as(OTHER, "select notify_staff('x', '/')")).rejects.toThrow("permission denied");
    await expect(as(OTHER, "update accounts set staff_alerts = true where id = $1", [OTHER])).rejects.toThrow("permission denied");
    await expect(save(MINOR)).rejects.toThrow();
  });
});
