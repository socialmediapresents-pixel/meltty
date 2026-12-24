import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SupabaseRepository } from "@/lib/data/supabase-repository";

const { SUPABASE_URL = "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY = "", SUPABASE_SECRET_KEY = "", MAILPIT_URL = "http://127.0.0.1:54324" } = process.env;
if (!/127\.0\.0\.1|localhost/.test(SUPABASE_URL)) throw new Error("このテストは手元のサーバーだけで動かします。");

const PASSWORD = "koiro-test-password";
const run = Date.now().toString(36);
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]).toString("base64")}`;
const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const connect = () => createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });

interface User { id: string; client: SupabaseClient; repo: SupabaseRepository }
const open: SupabaseClient[] = [];

async function login(email: string): Promise<User> {
  const client = connect();
  open.push(client);
  const repo = new SupabaseRepository(client);
  await repo.signIn(email, PASSWORD);
  return { id: (await client.auth.getUser()).data.user!.id, client, repo };
}

async function createMember(name: string, nickname: string): Promise<User> {
  const email = `${name}-${run}@example.com`;
  const { error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { nickname, invite_code: "koiro-local" } });
  if (error) throw error;
  const user = await login(email);
  await user.repo.verifyAge("1990-04-01");
  await user.repo.saveProfile({ nickname, avatar: "cat", photo: null, bio: "", topics: ["movie"], prefecture: "東京都" });
  return user;
}

let [hana, ken, taro, staff]: User[] = [];
const ok = (user: User | undefined) => user as User;

beforeAll(async () => {
  [hana, ken, taro, staff] = await Promise.all([createMember("hana", "はな"), createMember("ken", "けん"), createMember("taro", "たろう"), createMember("staff", "スタッフ")]);
  // 秘密の鍵を持つ人（本番ではデータベースの管理画面）だけが、管理者を決められる
  expect((await admin.from("accounts").update({ role: "admin" }).eq("id", ok(staff).id)).error).toBeNull();
});
afterAll(() => Promise.all(open.map((c) => c.removeAllChannels())));

describe("本物のサーバー", () => {
  it("招待コードがないと登録できず、確認メールを開くまでログインできない", async () => {
    const client = connect();
    const repo = new SupabaseRepository(client);
    const input = { email: `new-${run}@example.com`, password: PASSWORD, nickname: "あおい" };
    await expect(repo.signUp({ ...input, inviteCode: "wrong" })).rejects.toThrow("招待コード");
    await expect(repo.signUp({ ...input, password: "short", inviteCode: "koiro-local" })).rejects.toThrow("10文字以上");
    expect(await repo.signUp({ ...input, inviteCode: "koiro-local" })).toBe("confirm");
    await expect(repo.signIn(input.email, PASSWORD)).rejects.toThrow("届いたメール");
    const link = await vi.waitFor(async () => {
      const { messages } = await (await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${input.email}`)}`)).json() as { messages: { ID: string }[] };
      const mail = await (await fetch(`${MAILPIT_URL}/api/v1/message/${messages[0]!.ID}`)).json() as { Text: string };
      return mail.Text.match(/https?:\/\/[^\s)]+verify[^\s)]+/)![0];
    }, 8000);
    await fetch(link, { redirect: "manual" });
    await expect(repo.signIn(input.email, "wrong-password")).rejects.toThrow("違います");
    await repo.signIn(input.email, PASSWORD);
    expect(await repo.getMe()).toMatchObject({ nickname: "あおい", avatar: null, ageVerifiedAt: null });

    // 18歳未満と答えた人は、あとから書き直せない
    await expect(repo.listThreads("newest", "")).resolves.toEqual([]);
    await expect(repo.verifyAge("2020-01-01")).rejects.toThrow("18歳未満");
    await expect(repo.verifyAge("1990-01-01")).rejects.toThrow("18歳未満");
    expect((await repo.getMe())?.ageVerifiedAt).toBeNull();
    await expect(repo.saveProfile({ nickname: "あおい", avatar: "cat", photo: null, bio: "", topics: [], prefecture: null })).rejects.toThrow("年齢確認");
  });

  it("さがして申し込み、OKすると話せて、相手にすぐ届く", async () => {
    const [a, b] = [ok(hana), ok(ken)];
    const found = await a.repo.searchMembers({ prefecture: "東京都", topic: "movie", limit: 100 });
    expect(found.rows.map((m) => m.id)).toContain(b.id);
    expect(await a.repo.getRelation(b.id)).toEqual({ state: "new" });
    await a.repo.requestTalk(b.id, "movie");
    expect(await a.repo.getRelation(b.id)).toEqual({ state: "sent" });
    await expect(a.repo.requestTalk(b.id, "movie")).rejects.toThrow("申し込めません");
    const [request] = (await b.repo.listRequests()).received;
    expect(request).toMatchObject({ topic: "movie", partner: { nickname: "はな" } });
    const { talk } = await b.repo.acceptRequest(request!.id);
    expect(await a.repo.getRelation(b.id)).toEqual({ state: "talking", talkId: talk.id });

    await expect(b.repo.sendMessage(talk.id, "LINE教えて")).rejects.toThrow("禁止用語");
    await b.repo.sendMessage(talk.id, "090");
    await b.repo.sendMessage(talk.id, "1234");
    await expect(b.repo.sendMessage(talk.id, "5678")).rejects.toThrow("電話番号");
    const direct = await b.client.from("messages").insert({ talk_id: talk.id, sender_id: b.id, body: "090-1234-5678" });
    expect(direct.error?.code).toBe("23514"); // 画面を通さずに送っても止まる

    const heard = vi.fn();
    a.repo.subscribe(heard);
    // つながるまで少しかかるので、届くまで送り直す
    await vi.waitFor(async () => {
      heard.mockClear();
      await b.repo.sendMessage(talk.id, "こんにちは");
      await vi.waitFor(() => expect(heard).toHaveBeenCalled(), 1500);
    }, 15_000);
    const [summary] = await a.repo.listTalks();
    expect(summary).toMatchObject({ partner: { nickname: "けん" }, lastMessage: { body: "こんにちは" } });
    expect(summary!.unread).toBeGreaterThan(2);
    await a.repo.markRead(talk.id);
    expect((await a.repo.listTalks())[0]!.unread).toBe(0);
    expect((await a.repo.getTalk(talk.id))!.messages.slice(0, 2).map((m) => m.body)).toEqual(["090", "1234"]);
    expect(await ok(taro).repo.getTalk(talk.id)).toBeNull();
    expect((await ok(taro).client.from("messages").select("id")).data).toEqual([]);
  });

  it("写真は、運営が許可するまで本人にしか見えず、許可後に差し替えられない", async () => {
    const [a, b, s] = [ok(hana), ok(ken), ok(staff)];
    const id = await a.repo.createThread({ topic: "pet", title: `うちの猫 ${run}`, body: "見てください", photo: JPEG });
    const photo = async (u: User) => (await u.repo.getThread(id))!.thread.photo;
    expect(await photo(a)).toMatch(/^http/);
    expect(await photo(b)).toBeNull();
    const [file] = (await a.client.storage.from("photos").list(a.id)).data!;
    const path = `${a.id}/${file!.name}`;
    expect((await b.client.storage.from("photos").createSignedUrl(path, 60)).error).toBeTruthy();
    expect((await b.client.storage.from("photos").upload(`${a.id}/x.jpg`, new Blob(["x"], { type: "image/jpeg" }))).error).toBeTruthy();
    expect((await fetch(`${SUPABASE_URL}/storage/v1/object/public/photos/${path}`)).ok).toBe(false);

    const pending = (await s.repo.listPendingPhotos()).find((p) => p.id === id);
    expect(pending).toMatchObject({ kind: "thread", nickname: "はな" });
    await s.repo.reviewPhoto("thread", id, true);
    expect((await fetch((await photo(b))!)).ok).toBe(true);
    const swap = a.client.storage.from("photos");
    expect((await swap.upload(path, new Blob(["y"], { type: "image/jpeg" }), { upsert: true })).error).toBeTruthy();
    await swap.remove([path]);
    expect((await swap.upload(path, new Blob(["y"], { type: "image/jpeg" }))).error).toBeTruthy();
  });

  it("掲示板に書き込み、お気に入りに入れ、自分の投稿だけを消せる", async () => {
    const [a, b] = [ok(hana), ok(ken)];
    const daily = await a.repo.getDailyThread();
    expect((await b.repo.getDailyThread())?.thread.id).toBe(daily!.thread.id);
    expect(daily!.author.nickname).toBe("Koiro運営");
    const id = await a.repo.createThread({ topic: "food", title: `おにぎり ${run}`, body: "具は何が好き？", photo: null });
    await expect(a.repo.createThread({ topic: "food", title: "彼氏募集", body: "どうぞ", photo: null })).rejects.toThrow("恋人");
    await b.repo.addPost(id, "うめです", JPEG);
    const seen = (await a.repo.getThread(id))!;
    expect(seen.posts).toMatchObject([{ author: { nickname: "けん", topics: ["movie"] }, post: { body: "うめです", photo: null }, mine: false }]);
    expect((await b.repo.getThread(id))!.posts[0]!.post.photo).toMatch(/^http/);
    await b.repo.toggleFavorite(id);
    expect((await b.repo.listThreads("favorite", "")).map((t) => t.thread.id)).toEqual([id]);
    expect((await b.repo.listThreads("newest", `おにぎり ${run}`))[0]).toMatchObject({ replies: 1, favorite: true });
    expect((await b.repo.listThreads("newest", "")).some((t) => t.thread.id === daily!.thread.id)).toBe(false);
    await expect(b.repo.deletePost({ threadId: id, postId: null })).rejects.toThrow("自分の投稿");
    await b.repo.deletePost({ threadId: id, postId: seen.posts[0]!.post.id });
    expect((await a.repo.getThread(id))!.posts).toHaveLength(0);
    expect((await b.client.storage.from("photos").list(b.id)).data).toHaveLength(0);
  });

  it("通報された投稿を運営が消して凍結でき、凍結された人は使えず、退会して登録し直すこともできない", async () => {
    const [a, t, s] = [ok(hana), ok(taro), ok(staff)];
    const id = await t.repo.createThread({ topic: "chat", title: `もうかる話 ${run}`, body: "くわしくは私まで", photo: null });
    await a.repo.report(t.id, "money", "勧誘です", { threadId: id, postId: null });
    await expect(a.repo.resolveReport(id, "dismissed")).rejects.toThrow();
    await expect(a.repo.getOverview()).rejects.toThrow("管理者");
    const report = (await s.repo.listReports()).find((r) => r.targetId === t.id)!;
    expect(report).toMatchObject({ targetName: "たろう", reporterName: "はな", post: { quote: `もうかる話 ${run}\nくわしくは私まで` } });
    await s.repo.resolveReport(report.id, "suspended");
    expect(await a.repo.getThread(id)).toBeNull();
    expect(await t.repo.getMe()).toBeNull();
    await expect(t.repo.createThread({ topic: "chat", title: "まだ書ける？", body: "a", photo: null })).rejects.toThrow();
    await t.client.rpc("withdraw");
    await expect(t.repo.signIn(`taro-${run}@example.com`, PASSWORD)).rejects.toThrow("永久に凍結");
    expect((await s.repo.listMembers({ text: "たろう", status: "suspended", page: 0 })).rows.map((m) => m.id)).toContain(t.id);
    expect((await s.repo.getOverview()).members).toBeGreaterThan(2);
  });

  it("ブロックすると互いに見えなくなり、退会すると写真のファイルも消える", async () => {
    const [a, b, s] = [ok(hana), ok(ken), ok(staff)];
    await b.repo.saveProfile({ nickname: "けん", avatar: "dog", photo: JPEG, bio: "のんびり", topics: ["food"], prefecture: null });
    const me = (await b.repo.getMe())!;
    await b.repo.saveProfile({ nickname: "けん2", avatar: "dog", photo: me.photo, bio: "", topics: [], prefecture: null });
    expect(await b.repo.getMe()).toMatchObject({ nickname: "けん2", photo: me.photo });
    await b.repo.block(a.id);
    expect((await b.repo.listBlocked()).map((m) => m.id)).toEqual([a.id]);
    expect(await a.repo.listTalks()).toHaveLength(0);
    expect(await a.repo.getRelation(b.id)).toEqual({ state: "closed" });
    await b.repo.unblock(a.id);
    expect(await b.repo.listBlocked()).toHaveLength(0);
    await b.repo.withdraw();
    expect((await admin.storage.from("photos").list(b.id)).data).toHaveLength(0);
    await expect(b.repo.signIn(`ken-${run}@example.com`, PASSWORD)).rejects.toThrow("違います");
    expect((await s.repo.listMembers({ text: b.id, status: "all", page: 0 })).total).toBe(0);
  });

  it("通知の宛先は自分の分だけを出し入れでき、鍵と他人の宛先は見えない", async () => {
    const [a, s] = [ok(hana), ok(staff)];
    expect(await a.repo.getPushKey()).toMatch(/^[A-Za-z0-9_-]{87}$/);
    const device = { endpoint: `https://fcm.googleapis.com/fcm/send/test-${run}`, p256dh: (await a.repo.getPushKey())!, auth: "A".repeat(22) };
    const owner = async () => (await admin.from("push_subscriptions").select("member_id").eq("endpoint", device.endpoint)).data?.map((r) => r.member_id);
    await a.repo.savePush(device);
    await a.repo.savePush(device);
    expect(await owner()).toEqual([a.id]);
    for (const endpoint of ["http://127.0.0.1/x", "https://example.com/x", "https://fcm.googleapis.com.example.com/x", "https://fcm.googleapis.com@example.com/x"]) await expect(a.repo.savePush({ ...device, endpoint })).rejects.toThrow("この端末");
    await s.repo.removePush(device.endpoint);
    expect(await owner()).toEqual([a.id]);
    // iPhone アプリの宛先。決まった形だけを受け取り、最後にログインした人のものになる
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
    const holder = async () => (await admin.from("app_devices").select("member_id").eq("token", token)).data?.map((r) => r.member_id);
    await a.repo.saveAppDevice(token);
    await expect(a.repo.saveAppDevice("../../evil")).rejects.toThrow("この端末");
    await s.repo.removeAppDevice(token);
    expect(await holder()).toEqual([a.id]);
    await s.repo.saveAppDevice(token);
    expect(await holder()).toEqual([s.id]);
    await s.repo.removeAppDevice(token);
    expect(await holder()).toEqual([]);
    for (const table of ["push_config", "push_subscriptions", "app_devices"]) expect((await a.client.from(table).select("*")).error, table).toBeTruthy();
    for (const [name, args] of [["notify_member", { target: s.id, message: "x", path: "/" }], ["nickname_of", { member: s.id }]] as const) expect((await a.client.rpc(name, args)).error, name).toBeTruthy();
    expect((await fetch(`${SUPABASE_URL}/functions/v1/push`, { method: "POST", body: "{}", headers: { "x-push-secret": "wrong" } })).status).toBe(401);
    // 同じ端末で別の人がログインしたら、前の人あての通知は届かない
    await s.repo.savePush(device);
    expect(await owner()).toEqual([s.id]);
    await s.repo.removePush(device.endpoint);
    expect(await owner()).toEqual([]);
  });

  it("広告を登録すると会員に出て、表示が集計される", async () => {
    const [a, s] = [ok(hana), ok(staff)];
    const [ad] = await a.repo.listRunningAds("banner");
    const before = (await s.repo.listAds()).find((x) => x.ad.id === ad!.id)!.impressions;
    await a.repo.recordAdEvent(ad!.id, "impression");
    expect((await s.repo.listAds()).find((x) => x.ad.id === ad!.id)!.impressions).toBe(before + 1);
    await expect(a.repo.setAdStatus(ad!.id, "paused").then(async () => (await s.repo.listAds()).find((x) => x.ad.id === ad!.id)!.ad.status)).resolves.toBe("active");
  });
});
