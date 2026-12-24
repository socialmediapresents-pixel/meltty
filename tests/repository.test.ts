import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_PASSWORD, TOPICS, type TopicId } from "@/lib/constants";
import { LocalRepository } from "@/lib/data/local-repository";
import { findContact, isSolicitation } from "@/lib/contact-guard";
import { dailyThread, talkTime } from "@/lib/daily";
import { addDays } from "@/lib/date";
import { nextRenewal } from "@/lib/plan";
import { createSeedMembers } from "@/lib/seed/members";
import type { ProfileInput } from "@/lib/types";

const NOW = new Date("2026-12-21T03:00:00Z");
const PROFILE: ProfileInput = { nickname: "テスト", avatar: "cat", photo: null, bio: "", topics: ["movie", "travel"], prefecture: null };

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
}

let now = NOW;
let storage: MemoryStorage;
let repo: LocalRepository;
/** 回数の上限も確かめるため、ふだんは全員無料が終わった状態で試す */
const create = (members = createSeedMembers(), campaignGoal = 0) => new LocalRepository({ storage, now: () => now, members, replyDelayMs: 10, campaignGoal });
beforeEach(() => {
  storage = new MemoryStorage();
  now = NOW;
  repo = create();
});

const login = (name: string) => repo.signIn(`${name}@example.com`, DEMO_PASSWORD);
async function register(name: string) {
  await repo.signUp({ email: `${name}@example.com`, password: DEMO_PASSWORD, nickname: name });
  await repo.verifyAge("1995-01-01");
  await repo.saveProfile({ ...PROFILE, nickname: name });
  return (await repo.getMe())!.id;
}
/** 架空会員がいない状態で、ken が hana に申し込み、hana が OK する。最後は ken でログインしている */
async function pair() {
  repo = create([]);
  const hana = await register("hana");
  const ken = await register("ken");
  await repo.requestTalk(hana, "travel");
  await login("hana");
  const { talk } = await repo.acceptRequest((await repo.listRequests()).received[0]!.id);
  await login("ken");
  return { hana, ken, talkId: talk.id };
}
/** まだ話していない架空会員に申し込み、OK されるまで待つ */
async function talkWithSeed(topic: TopicId = "food") {
  const partner = (await repo.searchMembers({ prefecture: null, topic, limit: 100 })).rows.find((m) => m.id.startsWith("seed-"))!;
  const ad = await repo.requestTalk(partner.id, topic);
  const talkId = await vi.waitFor(async () => {
    const relation = await repo.getRelation(partner.id);
    if (relation.state !== "talking") throw new Error("まだ");
    return relation.talkId;
  });
  return { partner, ad, talkId };
}

describe("架空会員", () => {
  it("毎回同じ内容で、性別・年齢・写真を持たない", () => {
    const members = createSeedMembers(1000);
    expect(createSeedMembers(50)).toEqual(members.slice(0, 50));
    expect(Object.keys(members[0]!).sort()).toEqual(["avatar", "bio", "createdAt", "id", "nickname", "prefecture", "topics"]);
  });
});

describe("登録と年齢確認", () => {
  it("架空アドレス以外と、違うパスワードを受け付けない", async () => {
    const base = { nickname: "a", password: DEMO_PASSWORD, email: "a@example.com" };
    await expect(repo.signUp({ ...base, email: "someone@gmail.com" })).rejects.toThrow("example.com");
    await expect(repo.signUp({ ...base, password: "my-secret" })).rejects.toThrow("共通");
    await repo.signUp(base);
    await expect(repo.signUp(base)).rejects.toThrow("登録済み");
    expect([...storage.data.values()].join()).not.toContain("my-secret");
  });

  it("18歳の誕生日当日から利用でき、前日までは利用できない", async () => {
    await repo.signUp({ email: "a@example.com", password: DEMO_PASSWORD, nickname: "a" });
    await expect(repo.verifyAge("2008-12-22")).rejects.toThrow("18歳未満");
    await expect(repo.verifyAge("2000-02-31")).rejects.toThrow("正しく");
    await repo.verifyAge("2008-12-21");
    expect((await repo.getMe())?.ageVerifiedAt).toBeTruthy();
  });

  it("年齢確認の前は、プロフィール登録も検索もできない", async () => {
    await repo.signUp({ email: "a@example.com", password: DEMO_PASSWORD, nickname: "a" });
    await expect(repo.saveProfile(PROFILE)).rejects.toThrow("年齢確認");
    await expect(repo.requestTalk("seed-1", "movie")).rejects.toThrow("年齢確認");
  });

  it("画像や連絡先をプロフィールに入れられない", async () => {
    await login("demo-a");
    await expect(repo.saveProfile({ ...PROFILE, avatar: "data:image/png;base64,AAAA" as never })).rejects.toThrow("アイコン");
    await expect(repo.saveProfile({ ...PROFILE, bio: "LINE ID は abcd です" })).rejects.toThrow("連絡先");
    await expect(repo.saveProfile({ ...PROFILE, nickname: "@abcde" })).rejects.toThrow("連絡先");
  });
});

describe("アイコンの写真", () => {
  const PHOTO = "data:image/jpeg;base64,AAAA";
  it("運営が許可するまで相手に見えず、差し替えると確認待ちに戻る", async () => {
    const { ken, talkId } = await pair();
    const seen = async () => {
      await login("hana");
      return (await repo.getTalk(talkId))!.partner.photo;
    };
    await expect(repo.saveProfile({ ...PROFILE, photo: "https://example.com/a.jpg" })).rejects.toThrow("写真");
    await repo.saveProfile({ ...PROFILE, photo: PHOTO });
    await expect(repo.reviewPhoto("icon", ken, true)).rejects.toThrow("管理者だけ");
    expect(await seen()).toBeNull();
    await login("admin");
    expect((await repo.listMembers({ text: ken, status: "all", page: 0 })).rows[0]).toMatchObject({ photo: null });
    expect(await repo.listPendingPhotos()).toMatchObject([{ kind: "icon", id: ken, photo: PHOTO }]);
    await repo.reviewPhoto("icon", ken, true);
    expect(await seen()).toBe(PHOTO);
    await login("ken");
    await repo.saveProfile({ ...PROFILE, photo: `${PHOTO}BBBB` });
    expect(await seen()).toBeNull();
    await login("admin");
    await repo.reviewPhoto("icon", ken, false);
    await login("ken");
    expect((await repo.getMe())!.photo).toBeNull();
  });
});

describe("トーク", () => {
  it("申し込んで相手がOKすると始まり、相手の情報は公開してよいものだけ。同じ人とは二度始められない", async () => {
    await login("demo-a");
    const { partner, talkId } = await talkWithSeed("movie");
    const detail = (await repo.getTalk(talkId))!;
    expect(detail.partner.id).toBe(partner.id);
    expect(Object.keys(detail.partner).sort()).toEqual(["avatar", "bio", "id", "nickname", "photo", "prefecture", "topics"]);
    expect(detail.messages[0]?.body).toBe(TOPICS.movie.opener);
    await repo.endTalk(talkId);
    expect(await repo.getRelation(partner.id)).toEqual({ state: "closed" });
    await expect(repo.requestTalk(partner.id, "movie")).rejects.toThrow("申し込めません");
  });

  it("2人で会話でき、終えるとどちらからも開けない", async () => {
    const { hana, ken, talkId } = await pair();
    await repo.sendMessage(talkId, " こんにちは ");
    await login("hana");
    expect((await repo.listTalks())[0]).toMatchObject({ unread: 1, lastMessage: { body: "こんにちは" } });
    await repo.markRead(talkId);
    expect((await repo.listTalks())[0]?.unread).toBe(0);
    await repo.endTalk(talkId);
    await expect(repo.requestTalk(ken, "travel")).rejects.toThrow("申し込めません");
    await login("ken");
    expect(await repo.getTalk(talkId)).toBeNull();
    await expect(repo.sendMessage(talkId, "a")).rejects.toThrow("利用できません");
    await expect(repo.requestTalk(hana, "travel")).rejects.toThrow("申し込めません");
  });

  it("他人のトークは読むことも送ることも終えることもできない", async () => {
    await login("demo-a");
    expect(await repo.getTalk("talk-b")).toBeNull();
    await expect(repo.sendMessage("talk-b", "a")).rejects.toThrow("利用できません");
    await expect(repo.endTalk("talk-b")).rejects.toThrow("利用できません");
  });

  it("連絡先は保存も送信もされない。分けて送っても止まる", async () => {
    await login("demo-a");
    await expect(repo.sendMessage("talk-a", "090-1234-5678 です")).rejects.toThrow("連絡先は送れません（電話番号");
    await repo.sendMessage("talk-a", "090");
    await repo.sendMessage("talk-a", "1234");
    await expect(repo.sendMessage("talk-a", "5678")).rejects.toThrow("連絡先");
    expect((await repo.getTalk("talk-a"))!.messages.map((m) => m.body)).toEqual([TOPICS.movie.opener, "090", "1234"]);
  });

  it("架空会員は自動で返信する", async () => {
    await login("demo-a");
    vi.useFakeTimers();
    try {
      await repo.sendMessage("talk-a", "昨日、映画館に行きました");
      vi.advanceTimersByTime(20);
      const messages = (await repo.getTalk("talk-a"))!.messages;
      expect(messages).toHaveLength(3);
      expect(messages[2]).toMatchObject({ senderId: "seed-12", body: TOPICS.movie.replies[0] });
    } finally {
      vi.useRealTimers();
    }
  });

  it("申し込みと返事を3回するごとに、広告が1枚出る", async () => {
    await login("demo-a");
    await repo.startPremium();
    const shown: (string | null)[] = [];
    for (let i = 0; i < 5; i++) shown.push((await talkWithSeed()).ad?.id ?? null);
    const { received } = await repo.listRequests();
    shown.push((await repo.acceptRequest(received[0]!.id)).ad?.id ?? null, (await talkWithSeed()).ad?.id ?? null);
    expect(shown).toEqual([null, null, "ad-4", null, null, "ad-5", null]);
  });
});

describe("トークの申し込み", () => {
  /** 架空会員がいない状態で、ken が hana に申し込んだところまで進める */
  async function ask() {
    repo = create([]);
    const hana = await register("hana");
    const ken = await register("ken");
    await repo.requestTalk(hana, "travel");
    const sentId = (await repo.listRequests()).sent[0]!.id;
    return { hana, ken, sentId };
  }

  it("OKするまでトークは始まらず、OKできるのは申し込まれた人だけ", async () => {
    const { hana, ken, sentId } = await ask();
    expect(await repo.listTalks()).toHaveLength(0);
    expect(await repo.getRelation(hana)).toEqual({ state: "sent" });
    await expect(repo.requestTalk(hana, "movie")).rejects.toThrow("申し込めません");
    await expect(repo.acceptRequest(sentId)).rejects.toThrow("もう受けられません");
    await login("demo-a");
    await expect(repo.acceptRequest(sentId)).rejects.toThrow("もう受けられません");
    await expect(repo.cancelRequest(sentId)).rejects.toThrow("もう取り消せません");
    await login("hana");
    expect(await repo.getRelation(ken)).toMatchObject({ state: "received", request: { id: sentId, topic: "travel" } });
    await expect(repo.requestTalk(ken, "movie")).rejects.toThrow("申し込めません");
    const { talk } = await repo.acceptRequest(sentId);
    await expect(repo.acceptRequest(sentId)).rejects.toThrow("もう受けられません");
    expect((await repo.getTalk(talk.id))!.messages).toEqual([]);
    await login("ken");
    expect(await repo.getRelation(hana)).toEqual({ state: "talking", talkId: talk.id });
  });

  it("断られてもブロックされても、申し込んだ人には返事待ちに見える。もう一度は申し込めない", async () => {
    for (const refuse of [(id: string) => repo.declineRequest(id), (_: string, ken: string) => repo.block(ken)]) {
      storage = new MemoryStorage();
      const { hana, ken, sentId } = await ask();
      const before = await repo.listRequests();
      await login("hana");
      await refuse(sentId, ken);
      expect((await repo.listRequests()).received).toEqual([]);
      await login("ken");
      expect(await repo.listRequests()).toEqual(before);
      expect(await repo.getRelation(hana)).toEqual({ state: "sent" });
      await repo.cancelRequest(sentId);
      await expect(repo.requestTalk(hana, "travel")).rejects.toThrow("申し込めません");
    }
  });

  it("取り消すか7日たつと、相手からも消える", async () => {
    const { sentId } = await ask();
    now = new Date(NOW.getTime() + 7 * 86_400_000);
    expect((await repo.listRequests()).sent).toEqual([]);
    await login("hana");
    await expect(repo.acceptRequest(sentId)).rejects.toThrow("もう受けられません");
    now = NOW;
    await login("ken");
    await repo.cancelRequest(sentId);
    await login("hana");
    expect((await repo.listRequests()).received).toEqual([]);
  });

  it("返事を待てるのは一度に10人まで。断られた分も数え、取り消すと空く", async () => {
    repo = new LocalRepository({ storage, now: () => now, replyDelayMs: 60_000 });
    await login("demo-a");
    for (let i = 20; i < 30; i++) await repo.requestTalk(`seed-${i}`, "chat");
    await expect(repo.requestTalk("seed-30", "chat")).rejects.toThrow("一度に10人まで");
    await repo.cancelRequest((await repo.listRequests()).sent[0]!.id);
    await repo.requestTalk("seed-30", "chat");
  });

  it("申し込みの機能ができる前の保存データも、そのまま使える", async () => {
    await login("demo-a");
    const [key, raw] = [...storage.data.entries()][0]!;
    const old = JSON.parse(raw) as Record<string, unknown>;
    delete old.requests;
    storage.data.set(key, JSON.stringify(old));
    expect((await repo.listRequests()).received).toHaveLength(1);
    expect(await repo.listTalks()).toHaveLength(1);
  });
});

describe("相手をさがす", () => {
  const ALL = { prefecture: null, topic: null, limit: 1000 } as const;

  it("都道府県と趣味の両方に合う人だけが出て、渡すのは公開してよい情報だけ", async () => {
    await login("demo-a");
    const { rows, total } = await repo.searchMembers({ prefecture: "大阪府", topic: "music", limit: 1000 });
    expect(total).toBeGreaterThan(0);
    expect(rows.every((m) => m.prefecture === "大阪府" && m.topics.includes("music"))).toBe(true);
    expect(Object.keys(rows[0]!).sort()).toEqual(["avatar", "bio", "id", "nickname", "photo", "prefecture", "topics"]);
    expect((await repo.searchMembers({ ...ALL, limit: 5 })).rows).toHaveLength(5);
    const everyone = (await repo.searchMembers(ALL)).rows.map((m) => m.id);
    expect(everyone).toContain("demo-b");
    for (const id of ["demo-a", "admin", "seed-12"]) expect(everyone).not.toContain(id);
  });

  it("自分・ブロックした人・運営・もう申し込んだ人には申し込めず、回数の上限がある", async () => {
    await login("demo-a");
    await repo.requestTalk("demo-b", "music");
    await repo.block("seed-1");
    for (const id of ["demo-b", "demo-a", "seed-1", "admin", "だれでもない"]) await expect(repo.requestTalk(id, "music"), id).rejects.toThrow("申し込めません");
    const listed = (await repo.searchMembers(ALL)).rows.map((m) => m.id);
    for (const id of ["seed-1", "demo-b"]) expect(listed).not.toContain(id);
    await repo.requestTalk("seed-2", "music");
    await repo.requestTalk("seed-3", "music");
    await expect(repo.requestTalk("seed-4", "music")).rejects.toThrow("1日3人まで");
  });

  it("都道府県は任意で、選んだ人だけが都道府県でさがせる", async () => {
    await expect(repo.searchMembers(ALL)).rejects.toThrow("ログイン");
    const id = await register("hana");
    await expect(repo.saveProfile({ ...PROFILE, prefecture: "明るい町" as never })).rejects.toThrow("都道府県");
    const found = async () => {
      await login("demo-a");
      return (await repo.searchMembers({ ...ALL, prefecture: "沖縄県" })).rows.some((m) => m.id === id);
    };
    expect(await found()).toBe(false);
    await login("hana");
    await repo.saveProfile({ ...PROFILE, prefecture: "沖縄県" });
    expect(await found()).toBe(true);
  });
});

describe("プラン", () => {
  const photo = "data:image/jpeg;base64,EEEE";

  it("無料は1日にトーク3人・写真3枚まで。消しても戻らず、翌日に戻る", async () => {
    await login("demo-a");
    expect(await repo.getPlan()).toMatchObject({ premium: false, talksLeft: 3, photosLeft: 3 });
    for (let i = 0; i < 3; i++) await talkWithSeed();
    await expect(repo.requestTalk("seed-50", "food")).rejects.toThrow("1日3人まで");
    const id = await repo.createThread({ topic: "food", title: "a", body: "a", photo });
    await repo.deletePost({ threadId: id, postId: null });
    for (let i = 0; i < 2; i++) await repo.addPost("thread-1", "a", photo);
    await expect(repo.addPost("thread-1", "a", photo)).rejects.toThrow("1日3枚まで");
    await repo.addPost("thread-1", "写真なしなら送れる");
    expect(await repo.getPlan()).toMatchObject({ talksLeft: 0, photosLeft: 0 });
    now = new Date("2026-12-21T15:00:00Z"); // 日本時間で日付が変わる
    await talkWithSeed();
    expect(await repo.getPlan()).toMatchObject({ talksLeft: 2, photosLeft: 3 });
  });

  it("プレミアムは無制限で、解約しても更新日の前日まで使える", async () => {
    await login("demo-a");
    await expect(repo.cancelPremium()).rejects.toThrow("利用していません");
    await repo.startPremium();
    for (let i = 0; i < 5; i++) await talkWithSeed();
    expect(await repo.getPlan()).toEqual({ premium: true, campaign: false, trial: false, periodEnd: "2027-01-21", cancelled: false, talksLeft: null, photosLeft: null });
    now = new Date("2027-01-21T03:00:00Z");
    expect(await repo.getPlan()).toMatchObject({ premium: true, periodEnd: "2027-02-21" });
    await repo.cancelPremium();
    now = new Date("2027-02-20T03:00:00Z");
    expect(await repo.getPlan()).toMatchObject({ premium: true, cancelled: true, periodEnd: "2027-02-21" });
    now = new Date("2027-02-21T03:00:00Z");
    expect(await repo.getPlan()).toMatchObject({ premium: false, talksLeft: 3 });
    await login("admin");
    expect((await repo.getOverview()).premiumMembers).toBe(0);
  });

  it("有料プランを始めるまでは、何人になっても全員が無制限で使える", async () => {
    repo = new LocalRepository({ storage, now: () => now, members: createSeedMembers(1_200), replyDelayMs: 10 });
    await login("demo-a");
    expect(await repo.getPlan()).toMatchObject({ campaign: true, talksLeft: null, photosLeft: null });
    await expect(repo.startPremium()).rejects.toThrow("全員無料");
  });

  it("会員が目標の人数になるまでは全員無料で、一度終わったら人数が減っても戻らない", async () => {
    repo = create([], 4); // デモ会員2人がいる
    await login("demo-a");
    expect(await repo.getPlan()).toEqual({ premium: true, campaign: true, trial: false, periodEnd: null, cancelled: false, talksLeft: null, photosLeft: null });
    await expect(repo.startPremium()).rejects.toThrow("全員無料");
    await register("three");
    expect(await repo.getPlan()).toMatchObject({ campaign: true });
    await register("four");
    expect(await repo.getPlan()).toMatchObject({ campaign: false, trial: true });
    await repo.withdraw();
    await login("demo-a");
    expect(await repo.getPlan()).toMatchObject({ campaign: false, premium: false, talksLeft: 3 });
  });

  it("登録から1か月は全員無制限で、終わると課金されずに無料へ戻る", async () => {
    await register("hana");
    expect(await repo.getPlan()).toEqual({ premium: true, campaign: false, trial: true, periodEnd: "2027-01-21", cancelled: false, talksLeft: null, photosLeft: null });
    for (let i = 0; i < 5; i++) await talkWithSeed("movie");
    await expect(repo.startPremium()).rejects.toThrow("無料期間中");
    await expect(repo.cancelPremium()).rejects.toThrow("利用していません");
    await login("admin");
    expect((await repo.getOverview()).premiumMembers).toBe(0);
    await login("hana");
    now = new Date("2027-01-20T14:59:00Z"); // 日本時間で最終日の23:59
    expect(await repo.getPlan()).toMatchObject({ trial: true });
    now = new Date("2027-01-20T15:00:00Z");
    expect(await repo.getPlan()).toMatchObject({ premium: false, trial: false, talksLeft: 3 });
    await repo.startPremium();
    expect(await repo.getPlan()).toMatchObject({ premium: true, trial: false, periodEnd: "2027-02-21" });
  });

  it("月末に始めた契約は、短い月では月末に更新する", () => {
    expect(nextRenewal("2027-01-31", "2027-01-31")).toBe("2027-02-28");
    expect(nextRenewal("2027-01-31", "2027-02-28")).toBe("2027-03-31");
  });
});

describe("公式の投稿", () => {
  it("お題は毎日変わり、返信できて、一覧とは別に出る。使われなかったお題は残らない", async () => {
    await login("demo-a");
    const first = (await repo.getDailyThread())!;
    expect(first).toMatchObject({ mine: false, replies: 0, author: { nickname: "Koiro運営" } });
    const listed = async () => (await repo.listThreads("newest", "")).filter((t) => t.author.id === "official").map((t) => t.thread.id);
    expect(await listed()).toEqual([]);
    now = new Date("2026-12-21T15:00:00Z"); // 日本時間で翌日
    const second = (await repo.getDailyThread())!;
    expect(second.thread.title).not.toBe(first.thread.title);
    expect(await repo.getThread(first.thread.id)).toBeNull();
    await repo.addPost(second.thread.id, "書いてみました");
    now = new Date("2026-12-22T15:00:00Z");
    expect(await listed()).toEqual([second.thread.id]);
    expect((await repo.getThread(second.thread.id))!.replies).toBe(1);
  });

  it("お題はすべて掲示板のルールに合い、運営は通報・ブロック・トークの相手にならない", async () => {
    await login("demo-a");
    for (let i = 0; i < 28; i++) {
      const { title, body } = dailyThread(addDays("2027-01-01", i));
      expect(title.length).toBeLessThanOrEqual(40);
      expect(findContact(title + body) ?? isSolicitation(title + body), title).toBe(false);
    }
    const ref = { threadId: (await repo.getDailyThread())!.thread.id, postId: null };
    await expect(repo.deletePost(ref)).rejects.toThrow("自分の投稿");
    await expect(repo.report("official", "other", "", ref)).rejects.toThrow("見つかりません");
    await expect(repo.block("official")).rejects.toThrow("ブロックできません");
    await expect(repo.requestTalk("official", "chat")).rejects.toThrow("申し込めません");
    for (const nickname of ["Koiro運営", "公式", "ＫＯＩＲＯ"]) await expect(repo.saveProfile({ ...PROFILE, nickname }), nickname).rejects.toThrow("運営と間違え");
  });

  it("トークタイムは日本時間の21時から22時まで", () => {
    const at = (time: string) => talkTime(new Date(`2026-12-24T${time}+09:00`));
    expect(["00:00:00", "20:59:59", "21:00:00", "21:59:59", "22:00:00"].map(at)).toEqual(["before", "before", "now", "now", "after"]);
  });
});

describe("掲示板", () => {
  const input = { topic: "food" as const, title: "好きなおにぎりの具", body: "教えてください", photo: null };
  const titles = async (sort: "popular" | "newest" | "favorite", text = "") => (await repo.listThreads(sort, text)).map((t) => t.thread.title);

  it("並べ替え、検索、お気に入りができる", async () => {
    await login("demo-a");
    const counts = (await repo.listThreads("popular", "")).map((t) => t.replies);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    const id = await repo.createThread(input);
    expect((await titles("newest"))[0]).toBe(input.title);
    expect(await titles("newest", "おにぎりの具")).toEqual([input.title]);
    await repo.toggleFavorite(id);
    expect(await titles("favorite")).toEqual([input.title]);
    await repo.toggleFavorite(id);
    expect(await titles("favorite")).toEqual([]);
  });

  it("募集と連絡先は書けず、1日に作れる数に上限がある", async () => {
    await login("demo-a");
    await expect(repo.createThread({ ...input, title: "彼女募集" })).rejects.toThrow("募集");
    await expect(repo.createThread({ ...input, body: "LINEで話そう" })).rejects.toThrow("禁止用語");
    await expect(repo.addPost("thread-1", "090-1234-5678")).rejects.toThrow("連絡先");
    for (let i = 0; i < 5; i++) await repo.createThread(input);
    await expect(repo.createThread(input)).rejects.toThrow("1日5個まで");
  });

  it("スレッドの写真は、運営が許可するまで本人にしか見えない", async () => {
    const photo = "data:image/jpeg;base64,CCCC";
    await login("demo-a");
    await expect(repo.createThread({ ...input, photo: "data:image/svg+xml;base64,AAAA" })).rejects.toThrow("写真");
    const id = await repo.createThread({ ...input, photo });
    expect((await repo.getThread(id))!.thread).toMatchObject({ photo, photoApproved: false });
    await expect(repo.listPendingPhotos()).rejects.toThrow("管理者だけ");
    await expect(repo.reviewPhoto("thread", id, true)).rejects.toThrow("管理者だけ");
    const seen = async () => {
      await login("demo-b");
      const listed = (await repo.listThreads("newest", "")).find((t) => t.thread.id === id)!.thread.photo;
      expect((await repo.getThread(id))!.thread.photo).toBe(listed);
      return listed;
    };
    expect(await seen()).toBeNull();
    await login("admin");
    await repo.reviewPhoto("thread", id, true);
    expect(await repo.listPendingPhotos()).toEqual([]);
    expect(await seen()).toBe(photo);
    await login("admin");
    await repo.reviewPhoto("thread", id, false);
    expect(await seen()).toBeNull();
  });

  it("返信の写真も、運営が許可するまで本人にしか見えない", async () => {
    const photo = "data:image/jpeg;base64,DDDD";
    const seen = async (who: string) => {
      await login(who);
      return (await repo.getThread("thread-1"))!.posts.at(-1)!.post.photo;
    };
    await login("demo-a");
    await expect(repo.addPost("thread-1", " ", photo)).rejects.toThrow("ひとこと");
    await expect(repo.addPost("thread-1", "a", "https://example.com/a.jpg")).rejects.toThrow("写真");
    await repo.addPost("thread-1", "焼きそばです", photo);
    expect([await seen("demo-a"), await seen("demo-b")]).toEqual([photo, null]);
    await login("admin");
    const [pending] = await repo.listPendingPhotos();
    expect(pending).toMatchObject({ kind: "post", photo, title: "焼きそばです" });
    await repo.reviewPhoto("post", pending!.id, true);
    expect(await seen("demo-b")).toBe(photo);
    await login("admin");
    await repo.reviewPhoto("post", pending!.id, false);
    expect(await seen("demo-a")).toBeNull();
  });

  it("自分の投稿だけを消せる。スレッドを消すと返信も消える", async () => {
    await login("demo-a");
    const id = await repo.createThread(input);
    await login("demo-b");
    await repo.addPost(id, "梅です");
    await expect(repo.deletePost({ threadId: id, postId: null })).rejects.toThrow("自分の投稿");
    const postId = (await repo.getThread(id))!.posts[0]!.post.id;
    await login("demo-a");
    await expect(repo.deletePost({ threadId: id, postId })).rejects.toThrow("自分の投稿");
    await repo.deletePost({ threadId: id, postId: null });
    expect(await repo.getThread(id)).toBeNull();
    expect([...storage.data.values()].join()).not.toContain("梅です");
  });

  it("ブロックすると互いの投稿が見えず、返信もできない", async () => {
    await login("demo-a");
    const id = await repo.createThread(input);
    await repo.block("demo-b");
    await login("demo-b");
    expect(await repo.getThread(id)).toBeNull();
    await expect(repo.addPost(id, "a")).rejects.toThrow("見られません");
  });

  it("通報された投稿だけを、管理者が消せる", async () => {
    await login("demo-a");
    const { post, author } = (await repo.getThread("thread-1"))!.posts[0]!;
    const ref = { threadId: "thread-1", postId: post.id };
    await expect(repo.report("seed-1", "other", "", ref)).rejects.toThrow("見つかりません");
    await repo.report(author.id, "dating", "", ref);
    await login("admin");
    const report = (await repo.listReports()).find((r) => r.post)!;
    expect(report.post!.quote).toBe(post.body);
    await repo.resolveReport(report.id, "removed");
    await login("demo-a");
    expect((await repo.getThread("thread-1"))!.posts.map((p) => p.post.id)).not.toContain(post.id);
  });
});

describe("通報・ブロック・退会", () => {
  it("ブロックすると双方のトークが終わり、解除しても戻らない", async () => {
    const { ken, talkId } = await pair();
    await login("hana");
    await repo.block(ken);
    expect(await repo.getTalk(talkId)).toBeNull();
    await login("ken");
    expect(await repo.getTalk(talkId)).toBeNull();
    await expect(repo.sendMessage(talkId, "a")).rejects.toThrow();
    await login("hana");
    expect((await repo.listBlocked()).map((p) => p.id)).toEqual([ken]);
    await repo.unblock(ken);
    expect(await repo.listBlocked()).toHaveLength(0);
    expect(await repo.listTalks()).toHaveLength(0);
  });

  it("通報を受けて利用停止にすると、トークが使えなくなる", async () => {
    await login("demo-a");
    await repo.report("seed-12", "dating", "ダミー");
    await login("admin");
    const report = (await repo.listReports()).find((r) => r.targetId === "seed-12")!;
    await repo.resolveReport(report.id, "suspended");
    await login("demo-a");
    expect(await repo.listTalks()).toHaveLength(0);
    await expect(repo.sendMessage("talk-a", "a")).rejects.toThrow("利用できません");
  });

  it("利用停止された本人はログインできない", async () => {
    await login("admin");
    await repo.setMemberStatus("demo-a", "suspended");
    await expect(login("demo-a")).rejects.toThrow("永久に凍結");
  });

  it("退会すると本人のデータがすべて消え、ログインできなくなる", async () => {
    const id = await register("ken");
    const { partner: { id: target }, talkId } = await talkWithSeed("movie");
    await repo.requestTalk("demo-b", "movie");
    await repo.sendMessage(talkId, "こんにちは");
    await repo.createThread({ topic: "chat", title: "消えるはず", body: "a", photo: null });
    await repo.addPost("thread-1", "これも消える");
    await repo.toggleFavorite("thread-1");
    await repo.report(target, "other", "");
    await repo.block(target);
    await repo.withdraw();
    expect([...storage.data.values()].join()).not.toContain(id);
    await expect(login("ken")).rejects.toThrow("違います");
  });
});

describe("管理", () => {
  it("一般会員は管理機能を使えない", async () => {
    await login("demo-a");
    for (const call of [
      () => repo.getOverview(), () => repo.listReports(), () => repo.listAds(),
      () => repo.listMembers({ text: "", status: "all", page: 0 }),
      () => repo.setMemberStatus("seed-1", "suspended"), () => repo.setAdStatus("ad-1", "paused"),
      () => repo.resolveReport("report-1", "dismissed"),
    ]) await expect(call()).rejects.toThrow("管理者だけ");
  });

  it("広告の表示とクリックが、単価どおり収益に加わる", async () => {
    await login("admin");
    const row = async () => (await repo.listAds()).find((r) => r.ad.id === "ad-1")!;
    const before = await row();
    await repo.recordAdEvent("ad-1", "impression");
    await repo.recordAdEvent("ad-1", "click");
    const after = await row();
    expect(after.impressions - before.impressions).toBe(1);
    expect(after.clicks - before.clicks).toBe(1);
    expect(after.revenue - before.revenue).toBeCloseTo(0.12 + 15);
  });

  it("停止した広告は表示も集計もされない", async () => {
    await login("admin");
    await repo.setAdStatus("ad-1", "paused");
    const before = (await repo.listAds())[0]!.impressions;
    await repo.recordAdEvent("ad-1", "impression");
    expect((await repo.listAds())[0]!.impressions).toBe(before);
    expect((await repo.listRunningAds("banner")).map((a) => a.id)).not.toContain("ad-1");
  });

  it("会員を検索してページ送りできる", async () => {
    await login("admin");
    const first = await repo.listMembers({ text: "音楽", status: "all", page: 0 });
    const second = await repo.listMembers({ text: "音楽", status: "all", page: 1 });
    expect(first.rows).toHaveLength(first.pageSize);
    expect(first.total).toBeGreaterThan(first.pageSize);
    expect([...first.rows, ...second.rows].every((m) => m.topics.includes("music"))).toBe(true);
    expect(second.rows[0]?.id).not.toBe(first.rows[0]?.id);
  });
});

describe("保存", () => {
  it("開き直しても状態が残り、別タブの変更も読む", async () => {
    await login("demo-a");
    const other = create();
    await other.block("seed-12");
    expect((await repo.listBlocked()).map((p) => p.id)).toEqual(["seed-12"]);
  });

  it("保存データが壊れていたら初期状態に戻る", async () => {
    await login("demo-a");
    for (const key of storage.data.keys()) storage.setItem(key, "{broken");
    expect(await repo.getMe()).toBeNull();
    await login("demo-a");
    expect(await repo.listTalks()).toHaveLength(1);
  });
});
