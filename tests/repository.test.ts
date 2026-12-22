import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_PASSWORD } from "@/lib/constants";
import { LocalRepository } from "@/lib/data/local-repository";
import { ageOn } from "@/lib/date";
import { createSeedMembers } from "@/lib/seed/members";
import type { Gender } from "@/lib/types";

const NOW = new Date("2026-12-21T03:00:00Z");
const PROFILE = { nickname: "テスト", prefecture: "東京都", job: "", bio: "", interests: ["映画"], photos: ["demo:portrait:female:1"] };

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
}

let storage: MemoryStorage;
let repo: LocalRepository;
const create = (members = createSeedMembers()) => new LocalRepository({ storage, now: () => NOW, members, replyDelayMs: 10 });
beforeEach(() => {
  storage = new MemoryStorage();
  repo = create();
});

const login = (name: string) => repo.signIn(`${name}@example.com`, DEMO_PASSWORD);
async function register(name: string, gender: Gender) {
  await repo.signUp({ email: `${name}@example.com`, password: DEMO_PASSWORD, nickname: name, gender });
  await repo.verifyAge("1995-01-01");
  await repo.saveProfile({ ...PROFILE, nickname: name });
  return (await repo.getMe())!.id;
}
const allAges = { area: "", minAge: 18, maxAge: 60 };

describe("架空会員", () => {
  it("全員が成人で、毎回同じ内容になる", () => {
    const members = createSeedMembers(5000);
    expect(members.every((m) => ageOn(m.birthdate, NOW) >= 20)).toBe(true);
    for (const gender of ["female", "male"] as const) {
      const photos = members.filter((m) => m.gender === gender).map((m) => m.photos[0]!).filter((p) => p.startsWith("demo:photo:"));
      expect(new Set(photos).size).toBe(5);
      expect(photos.every((p) => p.startsWith(`demo:photo:${gender}-`))).toBe(true);
    }
    expect(createSeedMembers(50)).toEqual(members.slice(0, 50));
  });
});

describe("登録と年齢確認", () => {
  it("架空アドレス以外と、違うパスワードを受け付けない", async () => {
    const base = { nickname: "a", gender: "male" as const, password: DEMO_PASSWORD, email: "a@example.com" };
    await expect(repo.signUp({ ...base, email: "someone@gmail.com" })).rejects.toThrow("example.com");
    await expect(repo.signUp({ ...base, password: "my-secret" })).rejects.toThrow("共通");
    await repo.signUp(base);
    await expect(repo.signUp(base)).rejects.toThrow("登録済み");
    expect([...storage.data.values()].join()).not.toContain("my-secret");
  });

  it("18歳の誕生日当日から利用でき、前日までは利用できない", async () => {
    await repo.signUp({ email: "a@example.com", password: DEMO_PASSWORD, nickname: "a", gender: "male" });
    await expect(repo.verifyAge("2008-12-22")).rejects.toThrow("18歳未満");
    await expect(repo.verifyAge("2000-02-31")).rejects.toThrow("正しく");
    await repo.verifyAge("2008-12-21");
    expect((await repo.getMe())?.ageVerifiedAt).toBeTruthy();
  });

  it("年齢確認の前は、プロフィール登録も検索もできない", async () => {
    await repo.signUp({ email: "a@example.com", password: DEMO_PASSWORD, nickname: "a", gender: "male" });
    await expect(repo.saveProfile(PROFILE)).rejects.toThrow("年齢確認");
    await expect(repo.getDeck()).rejects.toThrow("年齢確認");
  });

  it("実際の画像データは写真として保存できない", async () => {
    await login("demo-male");
    await expect(repo.saveProfile({ ...PROFILE, photos: ["data:image/png;base64,AAAA"] })).rejects.toThrow("写真");
  });
});

describe("さがす・マッチング", () => {
  it("異性だけを、地域と年齢で絞り込む", async () => {
    await login("demo-male");
    await repo.saveFilters({ area: "region:関東", minAge: 25, maxAge: 30 });
    const kanto = ["東京都", "神奈川県", "埼玉県", "千葉県", "茨城県", "栃木県", "群馬県"];
    for (let i = 0; i < 15; i++) {
      const { profiles, ad } = await repo.getDeck();
      if (ad) await repo.finishSwipeAd();
      for (const p of profiles) {
        expect(p.gender).toBe("female");
        expect(kanto).toContain(p.prefecture);
        expect(p.age).toBeGreaterThanOrEqual(25);
        expect(p.age).toBeLessThanOrEqual(30);
        expect(p).not.toHaveProperty("birthdate");
      }
      if (profiles[0]) await repo.swipe(profiles[0].id, "skip");
    }
  });

  it("相互いいねのときだけマッチし、会話できる", async () => {
    const hana = await register("hana", "female");
    await repo.signOut();
    const ken = await register("ken", "male");
    expect((await repo.swipe(hana, "like")).match).toBeNull();
    expect(await repo.listMatches()).toHaveLength(0);

    await login("hana");
    const { match } = await repo.swipe(ken, "like");
    expect(match).not.toBeNull();
    await repo.sendMessage(match!.id, " こんにちは ");
    await login("ken");
    const [summary] = await repo.listMatches();
    expect(summary).toMatchObject({ unread: 1, lastMessage: { body: "こんにちは" } });
    await repo.markRead(match!.id);
    expect((await repo.listMatches())[0]?.unread).toBe(0);
  });

  it("相手がスキップしていたらマッチしない", async () => {
    const hana = await register("hana", "female");
    await repo.signOut();
    const ken = await register("ken", "male");
    await repo.swipe(hana, "skip");
    await login("hana");
    expect((await repo.swipe(ken, "like")).match).toBeNull();
  });

  it("他人のチャットは読むことも送ることもできない", async () => {
    await login("demo-male");
    expect(await repo.getMatch("match-f")).toBeNull();
    await expect(repo.sendMessage("match-f", "a")).rejects.toThrow("利用できません");
  });

  it("マッチング中の相手とだけ通話でき、履歴が残る", async () => {
    await login("demo-male");
    expect(await repo.placeCall("match-m")).toEqual({ answered: true });
    await repo.recordCall("match-m", 65.8);
    await repo.recordCall("match-m", null);
    const messages = (await repo.getMatch("match-m"))!.messages;
    expect(messages.slice(-2)).toMatchObject([{ body: "音声通話 1:05", callSeconds: 65 }, { callSeconds: null }]);

    await expect(repo.placeCall("match-f")).rejects.toThrow("利用できません");
    await expect(repo.recordCall("match-f", 1)).rejects.toThrow("利用できません");
    await repo.block("seed-12");
    await expect(repo.placeCall("match-m")).rejects.toThrow("利用できません");
  });

  it("架空会員は自動で返信する", async () => {
    vi.useFakeTimers();
    try {
      await login("demo-male");
      await repo.sendMessage("match-m", "お元気ですか？");
      vi.advanceTimersByTime(20);
      const messages = (await repo.getMatch("match-m"))!.messages;
      expect(messages).toHaveLength(3);
      expect(messages[2]?.senderId).toBe("seed-12");
    } finally {
      vi.useRealTimers();
    }
  });

  it("候補がいなくなったら空になり、スキップした人だけを戻せる", async () => {
    repo = create(createSeedMembers(6));
    await login("demo-male");
    await repo.saveFilters(allAges);
    const first = (await repo.getDeck()).profiles;
    await repo.swipe(first[0]!.id, "like");
    for (const p of first.slice(1)) await repo.swipe(p.id, "skip");
    expect((await repo.getDeck()).profiles).toHaveLength(0);
    await repo.resetSkips();
    expect((await repo.getDeck()).profiles).toHaveLength(first.length - 1);
  });
});

describe("スワイプ広告", () => {
  it("プロフィール10人ごとに1枚だけ出る", async () => {
    await login("demo-male");
    await repo.saveFilters(allAges);
    const shownAfter: number[] = [];
    let seen = 0;
    while (seen < 35) {
      const deck = await repo.getDeck();
      if (deck.ad) {
        shownAfter.push(seen);
        await repo.finishSwipeAd();
        expect((await repo.getDeck()).ad).toBeNull();
      } else {
        await repo.swipe(deck.profiles[0]!.id, "skip");
        seen++;
      }
    }
    expect(shownAfter).toEqual([10, 20, 30]);
  });

  it("再読み込みしても、見ていない広告は残る", async () => {
    await login("demo-male");
    for (let i = 0; i < 10; i++) await repo.swipe((await repo.getDeck()).profiles[0]!.id, "skip");
    expect((await create().getDeck()).ad).not.toBeNull();
  });
});

describe("通報・ブロック・退会", () => {
  it("ブロックすると双方から見えなくなり、チャットも終わる", async () => {
    const hana = await register("hana", "female");
    await repo.signOut();
    const ken = await register("ken", "male");
    await repo.swipe(hana, "like");
    await login("hana");
    const { match } = await repo.swipe(ken, "like");
    await repo.block(ken);
    expect(await repo.getMatch(match!.id)).toBeNull();
    await login("ken");
    expect(await repo.getMatch(match!.id)).toBeNull();
    await expect(repo.sendMessage(match!.id, "a")).rejects.toThrow();
    await login("hana");
    expect((await repo.listBlocked()).map((p) => p.id)).toEqual([ken]);
    await repo.unblock(ken);
    expect(await repo.listBlocked()).toHaveLength(0);
  });

  it("通報を受けて利用停止にすると、検索とチャットから消える", async () => {
    await login("demo-male");
    await repo.report("seed-12", "money", "ダミー");
    await login("admin");
    const report = (await repo.listReports()).find((r) => r.targetId === "seed-12")!;
    await repo.resolveReport(report.id, "suspended");
    await login("demo-male");
    expect(await repo.listMatches()).toHaveLength(0);
    await expect(repo.swipe("seed-12", "like")).rejects.toThrow();
  });

  it("利用停止された本人はログインできない", async () => {
    await login("admin");
    await repo.setMemberStatus("demo-male", "suspended");
    await expect(login("demo-male")).rejects.toThrow("利用停止中");
  });

  it("退会すると本人のデータがすべて消え、ログインできなくなる", async () => {
    const id = await register("ken", "male");
    const target = (await repo.getDeck()).profiles[0]!.id;
    await repo.swipe(target, "like");
    await repo.report(target, "other", "");
    await repo.block(target);
    await repo.withdraw();
    expect([...storage.data.values()].join()).not.toContain(id);
    await expect(login("ken")).rejects.toThrow("違います");
  });
});

describe("管理", () => {
  it("一般会員は管理機能を使えない", async () => {
    await login("demo-male");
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
    const first = await repo.listMembers({ text: "東京都", status: "all", page: 0 });
    const second = await repo.listMembers({ text: "東京都", status: "all", page: 1 });
    expect(first.rows).toHaveLength(first.pageSize);
    expect(first.total).toBeGreaterThan(first.pageSize);
    expect([...first.rows, ...second.rows].every((m) => m.prefecture === "東京都")).toBe(true);
    expect(second.rows[0]?.id).not.toBe(first.rows[0]?.id);
  });
});

describe("保存", () => {
  it("開き直しても状態が残り、別タブの変更も読む", async () => {
    await login("demo-male");
    const other = create();
    await other.block("seed-12");
    expect((await repo.listBlocked()).map((p) => p.id)).toEqual(["seed-12"]);
  });

  it("保存データが壊れていたら初期状態に戻る", async () => {
    await login("demo-male");
    for (const key of storage.data.keys()) storage.setItem(key, "{broken");
    expect(await repo.getMe()).toBeNull();
    await login("demo-male");
    expect(await repo.listMatches()).toHaveLength(1);
  });
});
