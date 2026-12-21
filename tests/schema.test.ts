import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/** 将来の Supabase 用 SQL を、組み込みの PostgreSQL で実際に動かして確かめる */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [HANA, KEN, TARO, MINOR, ADMIN] = [id(900001), id(900002), id(900003), id(900004), id(900005)] as [string, string, string, string, string];
let db: PGlite;

/** ログイン中の会員として実行する（Supabase の authenticated ロールと同じ条件） */
async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []): Promise<T[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [user]);
    await tx.exec("set local role authenticated");
    return (await tx.query<T>(sql, params)).rows;
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  `);
  await db.exec(readFileSync(new URL("../supabase/migrations/0001_init.sql", import.meta.url), "utf8"));
  await db.exec(`
    insert into auth.users select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(1, 50000) n;
    insert into auth.users values ('${HANA}'), ('${KEN}'), ('${TARO}'), ('${MINOR}'), ('${ADMIN}');
    update accounts set birthdate = date '1975-01-01' + (right(id::text, 5)::int % 10000), age_verified_at = now();
    update accounts set birthdate = '1995-01-01' where id in ('${HANA}', '${KEN}', '${TARO}');
    update accounts set birthdate = current_date - interval '17 years', age_verified_at = null where id = '${MINOR}';
    update accounts set role = 'admin' where id = '${ADMIN}';
    insert into profiles (id, nickname, gender, prefecture, photos, last_active_at)
    select id, '会員', (case when right(id::text, 5)::int % 2 = 0 then 'female' else 'male' end)::gender,
      (array['東京都','大阪府','福岡県','北海道','愛知県'])[1 + right(id::text, 5)::int % 5], '{a}',
      now() - right(id::text, 5)::int * interval '1 minute' - interval '1 day'
    from accounts where id not in ('${HANA}', '${KEN}', '${TARO}', '${MINOR}', '${ADMIN}');
    insert into profiles (id, nickname, gender, prefecture, photos) values
      ('${HANA}', 'はな', 'female', '東京都', '{a}'), ('${KEN}', 'けん', 'male', '東京都', '{a}'), ('${TARO}', 'たろう', 'male', '東京都', '{a}');
    analyze;
  `);
});
afterAll(() => db.close());

describe("Supabase 用スキーマ", () => {
  it("5万人いても、候補の検索が短時間で終わる", async () => {
    const started = performance.now();
    const rows = await as<{ prefecture: string; age: number }>(KEN, "select * from discover_candidates(array['大阪府'], 25, 35)");
    const elapsed = performance.now() - started;
    expect(rows).toHaveLength(20);
    expect(rows.every((r) => r.prefecture === "大阪府" && r.age >= 25 && r.age <= 35)).toBe(true);
    expect(rows[0]).not.toHaveProperty("birthdate");
    console.info(`候補検索: ${elapsed.toFixed(0)}ms / 50,000人`);
    expect(elapsed).toBeLessThan(1000);
  });

  it("相互いいねでマッチし、当事者だけが会話できる", async () => {
    const like = (from: string, to: string) => as<{ m: string | null }>(from, "select record_swipe($1, 'like') m", [to]);
    expect((await like(HANA, KEN))[0]?.m).toBeNull();
    const matchId = (await like(KEN, HANA))[0]?.m;
    expect(matchId).toBeTruthy();
    const send = (from: string, sender = from) => as(from, "insert into messages (match_id, sender_id, body) values ($1, $2, 'こんにちは')", [matchId, sender]);
    await send(KEN);
    await expect(send(TARO)).rejects.toThrow();
    await expect(send(KEN, HANA)).rejects.toThrow();
    expect(await as(HANA, "select * from messages")).toHaveLength(1);
    expect(await as(TARO, "select * from messages")).toHaveLength(0);
    expect((await as(HANA, "select * from match_partners()"))[0]).toMatchObject({ nickname: "けん" });

    await as(HANA, "insert into blocks (from_id, to_id) values ($1, $2)", [HANA, KEN]);
    await expect(send(KEN)).rejects.toThrow();
    expect(await as(KEN, "select * from match_partners()")).toHaveLength(0);
    await expect(like(KEN, HANA)).rejects.toThrow();
  });

  it("年齢確認前の人は何もできず、自分で確認済みにもできない", async () => {
    expect(await as(MINOR, "select * from discover_candidates(null, 18, null)")).toHaveLength(0);
    await expect(as(MINOR, "select record_swipe($1, 'like')", [HANA])).rejects.toThrow();
    await expect(as(MINOR, "update accounts set age_verified_at = now()")).rejects.toThrow();
    await expect(as(MINOR, "insert into profiles (id, nickname, gender, prefecture, photos) values ($1, 'a', 'male', '東京都', '{a}')", [MINOR])).rejects.toThrow();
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
    await as(TARO, "insert into reports (reporter_id, target_id, reason) values ($1, $2, 'fake')", [TARO, HANA]);
    expect(await as(ADMIN, "select * from reports")).toHaveLength(1);
    await as(ADMIN, "update accounts set status = 'suspended' where id = $1", [HANA]);
    await expect(as(TARO, "select record_swipe($1, 'like')", [HANA])).rejects.toThrow();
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
    for (const sql of ["profiles where id = $1", "swipes where $1 in (from_id, to_id)", "matches where $1 in (user_a, user_b)", "messages where sender_id = $1"]) {
      expect((await db.query(`select 1 from ${sql}`, [KEN])).rows).toHaveLength(0);
    }
  });
});
