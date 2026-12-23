import { adPerformance, isAdRunning, isTalkAdDue, revenueReport } from "../ads";
import {
  AVATARS, DEMO_EMAIL_DOMAIN, DEMO_PASSWORD, MAX_BIO, MAX_MESSAGE, MAX_NICKNAME, MAX_TOPICS, MIN_AGE,
  TALKS_PER_AD, TOPICS, isTopic, type TopicId,
} from "../constants";
import { findContact, findSplitPhone } from "../contact-guard";
import { ageOn, dateKey, isDateKey } from "../date";
import { hash } from "../hash";
import { isPhotoData } from "../photo-file";
import { createSeedAds, createSeedStats } from "../seed/ads";
import { createSeedMembers, type SeedMember } from "../seed/members";
import type {
  Account, Ad, AdDailyStat, AdInput, AdPlacement, Block, MemberRow, MemberStatus, Message, ProfileInput,
  PublicProfile, Report, ReportReason, ReportView, Talk, TalkDetail, TalkSummary,
} from "../types";
import { AppError, type AdminOverview, type KoiroRepository, type MemberQuery, type SignUpInput, type StartedTalk } from "./repository";

export const STORAGE_KEY = "koiro-demo-v4";
const PAGE_SIZE = 20;

interface Db {
  sessionId: string | null;
  accounts: Account[];
  /** 管理者が利用停止にした架空会員 */
  suspendedSeedIds: string[];
  talks: Talk[];
  messages: Message[];
  blocks: Block[];
  reports: Report[];
  ads: Ad[];
  adStats: AdDailyStat[];
}

export interface LocalRepositoryOptions {
  storage: Pick<Storage, "getItem" | "setItem">;
  now?: () => Date;
  members?: SeedMember[];
  replyDelayMs?: number;
}

const REPLIES = [
  "わかります。もう少し詳しく聞いてみたいです。",
  "それ、ずっと気になっていました。",
  "いいですね。きっかけは何でしたか？",
];

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function rejectContact(found: string | null) {
  if (found) throw new AppError(found === "禁止用語"
    ? "「LINE」「連絡先」などの禁止用語は送れません。連絡先の交換はできません。"
    : `連絡先は送れません（${found}と判断しました）。Koiroの中だけでお話しください。`);
}

function demoAccount(id: string, patch: Partial<Account>): Account {
  return {
    id, email: `${id}@${DEMO_EMAIL_DOMAIN}`, role: "member", status: "active",
    birthdate: "1996-05-10", ageVerifiedAt: "2026-11-01T00:00:00.000Z", createdAt: "2026-11-01T00:00:00.000Z",
    nickname: "", avatar: null, photo: null, photoApproved: false, bio: "", topics: [], talkCount: 0,
    ...patch,
  };
}

function createDb(now: Date): Db {
  const ads = createSeedAds(now);
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  return {
    sessionId: null,
    accounts: [
      demoAccount("demo-a", { nickname: "ゆうき", avatar: "cat", topics: ["movie", "food"], bio: "デモ用の架空プロフィールです。" }),
      demoAccount("demo-b", { nickname: "みづき", avatar: "moon", topics: ["book", "music"], bio: "デモ用の架空プロフィールです。" }),
      demoAccount("admin", { role: "admin", nickname: "運営" }),
    ],
    suspendedSeedIds: [],
    talks: [
      { id: "talk-a", topic: "movie", memberIds: ["demo-a", "seed-12"], createdAt: at(125), closedAt: null, lastReadAt: {} },
      { id: "talk-b", topic: "book", memberIds: ["demo-b", "seed-13"], createdAt: at(125), closedAt: null, lastReadAt: {} },
    ],
    messages: [
      { id: "message-a", talkId: "talk-a", senderId: "seed-12", body: TOPICS.movie.opener, at: at(120) },
      { id: "message-b", talkId: "talk-b", senderId: "seed-13", body: TOPICS.book.opener, at: at(120) },
    ],
    blocks: [],
    reports: [
      { id: "report-1", reporterId: "seed-20", targetId: "seed-41", reason: "money", detail: "投資の話を何度も持ちかけられました。（ダミーの通報です）", at: at(300), status: "open" },
      { id: "report-2", reporterId: "seed-33", targetId: "seed-58", reason: "dating", detail: "会う約束をしつこく求められました。（ダミーの通報です）", at: at(1500), status: "open" },
    ],
    ads,
    adStats: createSeedStats(ads, now),
  };
}

export class LocalRepository implements KoiroRepository {
  private readonly storage: LocalRepositoryOptions["storage"];
  private readonly now: () => Date;
  private readonly seeds: SeedMember[];
  private readonly seedById: Map<string, SeedMember>;
  private readonly replyDelayMs: number;
  private readonly listeners = new Set<() => void>();
  private cache: { raw: string; db: Db } | null = null;

  constructor({ storage, now = () => new Date(), members = createSeedMembers(), replyDelayMs = 1800 }: LocalRepositoryOptions) {
    this.storage = storage;
    this.now = now;
    this.seeds = members;
    this.seedById = new Map(members.map((m) => [m.id, m]));
    this.replyDelayMs = replyDelayMs;
  }

  // ---- 保存と通知 ----

  /** 別タブの変更を取りこぼさないよう、毎回 storage の内容を正とする */
  private read(): Db {
    const raw = this.storage.getItem(STORAGE_KEY);
    if (raw && this.cache?.raw === raw) return this.cache.db;
    let db: Db | null = null;
    if (raw) {
      try {
        db = JSON.parse(raw) as Db;
      } catch {
        db = null; // 壊れた保存データはデモの初期状態に戻す
      }
    }
    if (db && raw) {
      this.cache = { raw, db };
      return db;
    }
    return this.persist(createDb(this.now()));
  }

  private persist(db: Db): Db {
    const raw = JSON.stringify(db);
    try {
      this.storage.setItem(STORAGE_KEY, raw);
    } catch {
      this.cache = null;
      throw new AppError("ブラウザに保存できませんでした。空き容量やプライベートモードの設定をご確認ください。");
    }
    this.cache = { raw, db };
    return db;
  }

  private write<T>(change: (db: Db) => T): T {
    const db = structuredClone(this.read());
    const result = change(db);
    this.persist(db);
    this.notify();
    return result;
  }

  notify() {
    for (const listener of [...this.listeners]) listener();
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  // ---- 共通の読み取り ----

  private accountOf(db: Db): Account {
    const me = db.accounts.find((a) => a.id === db.sessionId);
    if (!me) throw new AppError("ログインしてください。");
    if (me.status === "suspended") throw new AppError("このアカウントは利用停止中です。");
    return me;
  }

  /** 会員向け機能は、年齢確認とプロフィール登録を終えた人だけが使える */
  private memberOf(db: Db): Account {
    const me = this.accountOf(db);
    if (me.role !== "member" || !me.ageVerifiedAt || !me.avatar) throw new AppError("年齢確認とプロフィール登録を完了してください。");
    return me;
  }

  private requireAdmin(db: Db) {
    if (this.accountOf(db).role !== "admin") throw new AppError("管理者だけが利用できます。");
  }

  private profileOf(db: Db, id: string): PublicProfile | null {
    const m = this.seedById.get(id) ?? db.accounts.find((a) => a.id === id && a.role === "member");
    if (!m) return null;
    return { id: m.id, nickname: m.nickname, avatar: m.avatar ?? "cloud", photo: "photo" in m && m.photoApproved ? m.photo : null, bio: m.bio, topics: m.topics };
  }

  private statusOf(db: Db, id: string): MemberStatus {
    if (db.suspendedSeedIds.includes(id)) return "suspended";
    return db.accounts.find((a) => a.id === id)?.status ?? "active";
  }

  private isBlocked(db: Db, a: string, b: string) {
    return db.blocks.some((x) => (x.fromId === a && x.toId === b) || (x.fromId === b && x.toId === a));
  }

  private openTalk(db: Db, me: Account, talkId: string): Talk {
    const talk = db.talks.find((t) => t.id === talkId && t.memberIds.includes(me.id) && !t.closedAt);
    if (!talk || this.statusOf(db, partnerId(talk, me.id)) === "suspended") throw new AppError("このトークは利用できません。");
    return talk;
  }

  private checkNickname(value: string): string {
    const nickname = value.trim();
    if (!nickname || nickname.length > MAX_NICKNAME) throw new AppError(`ニックネームは1〜${MAX_NICKNAME}文字で入力してください。`);
    rejectContact(findContact(nickname));
    return nickname;
  }

  // ---- 会員登録・ログイン ----

  async getMe() {
    const db = this.read();
    const me = db.accounts.find((a) => a.id === db.sessionId);
    return me && me.status === "active" ? me : null;
  }

  async signUp({ email, password, nickname }: SignUpInput) {
    const address = email.trim().toLowerCase();
    if (!new RegExp(`^[a-z0-9._+-]+@${DEMO_EMAIL_DOMAIN.replace(".", "\\.")}$`).test(address)) {
      throw new AppError(`試作品では @${DEMO_EMAIL_DOMAIN} の架空アドレスだけを使えます。`);
    }
    if (password !== DEMO_PASSWORD) throw new AppError(`試作品のパスワードは ${DEMO_PASSWORD} で共通です。`);
    const name = this.checkNickname(nickname);
    this.write((db) => {
      if (db.accounts.some((a) => a.email === address)) throw new AppError("このメールアドレスは登録済みです。");
      const account = demoAccount(newId(), {
        email: address, nickname: name, birthdate: null, ageVerifiedAt: null, createdAt: this.now().toISOString(),
      });
      db.accounts.push(account);
      db.sessionId = account.id;
    });
  }

  async signIn(email: string, password: string) {
    this.write((db) => {
      const account = db.accounts.find((a) => a.email === email.trim().toLowerCase());
      if (!account || password !== DEMO_PASSWORD) throw new AppError("メールアドレスまたはパスワードが違います。");
      if (account.status === "suspended") throw new AppError("このアカウントは利用停止中です。");
      db.sessionId = account.id;
    });
  }

  async signOut() {
    this.write((db) => void (db.sessionId = null));
  }

  async verifyAge(birthdate: string) {
    const today = dateKey(this.now());
    if (!isDateKey(birthdate) || birthdate > today || birthdate < "1900-01-01") throw new AppError("生年月日を正しく入力してください。");
    if (ageOn(birthdate, this.now()) < MIN_AGE) throw new AppError("18歳未満の方はご利用いただけません。");
    this.write((db) => {
      const me = this.accountOf(db);
      if (me.ageVerifiedAt) throw new AppError("年齢確認は完了しています。");
      me.birthdate = birthdate;
      me.ageVerifiedAt = this.now().toISOString();
    });
  }

  async saveProfile(input: ProfileInput) {
    const nickname = this.checkNickname(input.nickname);
    const bio = input.bio.trim();
    if (!input.avatar || !Object.hasOwn(AVATARS, input.avatar)) throw new AppError("アイコンを選んでください。");
    if (input.photo && !isPhotoData(input.photo)) throw new AppError("この写真は使えません。別の写真を選んでください。");
    if (bio.length > MAX_BIO) throw new AppError(`ひとことは${MAX_BIO}文字以内で入力してください。`);
    rejectContact(findContact(bio));
    if (input.topics.length > MAX_TOPICS || !input.topics.every(isTopic)) throw new AppError(`好きな話題は${MAX_TOPICS}個まで選べます。`);
    this.write((db) => {
      const me = this.accountOf(db);
      if (!me.ageVerifiedAt) throw new AppError("先に年齢確認を完了してください。");
      if (input.photo !== me.photo) me.photoApproved = false;
      Object.assign(me, { nickname, bio, avatar: input.avatar, photo: input.photo, topics: input.topics });
    });
  }

  /** 本人のデータと、本人が関わるやり取りをすべて消す */
  async withdraw() {
    this.write((db) => {
      const me = this.accountOf(db);
      if (me.role === "admin") throw new AppError("管理者アカウントは退会できません。");
      const closed = new Set(db.talks.filter((t) => t.memberIds.includes(me.id)).map((t) => t.id));
      const mine = (row: { fromId: string; toId: string }) => row.fromId === me.id || row.toId === me.id;
      db.accounts = db.accounts.filter((a) => a.id !== me.id);
      db.talks = db.talks.filter((t) => !closed.has(t.id));
      db.messages = db.messages.filter((m) => !closed.has(m.talkId));
      db.blocks = db.blocks.filter((b) => !mine(b));
      db.reports = db.reports.filter((r) => r.reporterId !== me.id && r.targetId !== me.id);
      db.sessionId = null;
    });
  }

  // ---- トーク ----

  /**
   * 選んだ話題で話せる人を、アプリが1人決める。前に話した人とは二度つながらない。
   * 試作品では架空会員がいつでも待っている。架空会員がいなければ、同じブラウザのほかの会員とつなぐ。
   */
  async startTalk(topic: TopicId): Promise<StartedTalk> {
    if (!isTopic(topic)) throw new AppError("話題を選んでください。");
    this.memberOf(this.read());
    await new Promise((resolve) => setTimeout(resolve, this.replyDelayMs));
    return this.write((db) => {
      const me = this.memberOf(db);
      const met = new Set(db.talks.filter((t) => t.memberIds.includes(me.id)).map((t) => partnerId(t, me.id)));
      const canTalk = (m: { id: string; topics: TopicId[] }) =>
        m.id !== me.id && m.topics.includes(topic) && !met.has(m.id) && !this.isBlocked(db, me.id, m.id) && this.statusOf(db, m.id) === "active";
      const seeds = this.seeds.filter(canTalk);
      const partner = seeds.length
        ? seeds[hash(`${me.id}-${me.talkCount}`) % seeds.length]
        : db.accounts.find((a) => a.role === "member" && a.ageVerifiedAt && a.avatar && canTalk(a));
      if (!partner) throw new AppError("いまこの話題で話せる人がいません。別の話題を選んでください。");

      const at = this.now().toISOString();
      const talk: Talk = { id: newId(), topic, memberIds: [me.id, partner.id], createdAt: at, closedAt: null, lastReadAt: {} };
      db.talks.push(talk);
      me.talkCount += 1;
      if (this.seedById.has(partner.id)) db.messages.push({ id: newId(), talkId: talk.id, senderId: partner.id, body: TOPICS[topic].opener, at });
      const ads = this.runningAds(db, "talk");
      const ad = isTalkAdDue(me.talkCount) ? (ads[(me.talkCount / TALKS_PER_AD - 1) % ads.length] ?? null) : null;
      return { talk, ad };
    });
  }

  /** どちらか一方が終えれば、二人とも開けなくなる */
  async endTalk(talkId: string) {
    this.write((db) => void (this.openTalk(db, this.memberOf(db), talkId).closedAt = this.now().toISOString()));
  }

  private messagesOf(db: Db, talkId: string) {
    return db.messages.filter((m) => m.talkId === talkId);
  }

  async listTalks(): Promise<TalkSummary[]> {
    const db = this.read();
    const me = this.memberOf(db);
    return db.talks
      .filter((t) => t.memberIds.includes(me.id) && !t.closedAt && this.statusOf(db, partnerId(t, me.id)) === "active")
      .flatMap((talk) => {
        const partner = this.profileOf(db, partnerId(talk, me.id));
        if (!partner) return [];
        const messages = this.messagesOf(db, talk.id);
        const readAt = talk.lastReadAt[me.id] ?? "";
        return [{ talk, partner, lastMessage: messages.at(-1) ?? null, unread: messages.filter((m) => m.senderId !== me.id && m.at > readAt).length }];
      })
      .sort((a, b) => (b.lastMessage?.at ?? b.talk.createdAt).localeCompare(a.lastMessage?.at ?? a.talk.createdAt));
  }

  async getTalk(talkId: string): Promise<TalkDetail | null> {
    const summary = (await this.listTalks()).find((s) => s.talk.id === talkId);
    if (!summary) return null;
    return { talk: summary.talk, partner: summary.partner, messages: this.messagesOf(this.read(), talkId) };
  }

  async sendMessage(talkId: string, body: string) {
    const text = body.trim();
    if (!text) return;
    if (text.length > MAX_MESSAGE) throw new AppError(`メッセージは${MAX_MESSAGE}文字以内で入力してください。`);
    const talk = this.write((db) => {
      const me = this.memberOf(db);
      const open = this.openTalk(db, me, talkId);
      const mine = this.messagesOf(db, talkId).filter((m) => m.senderId === me.id).map((m) => m.body);
      rejectContact(findContact(text) ?? findSplitPhone(mine, text));
      db.messages.push({ id: newId(), talkId, senderId: me.id, body: text, at: this.now().toISOString() });
      return { ...open, partner: partnerId(open, me.id) };
    });
    if (this.seedById.has(talk.partner)) setTimeout(() => this.autoReply(talkId, talk.topic, talk.partner), this.replyDelayMs);
  }

  /** 架空会員からの自動返信。相手が人のときは動かない */
  private autoReply(talkId: string, topic: TopicId, partner: string) {
    const db = this.read();
    if (!db.talks.some((t) => t.id === talkId && !t.closedAt) || this.statusOf(db, partner) === "suspended") return;
    const pool: string[] = [...TOPICS[topic].replies, ...REPLIES];
    const sent = this.messagesOf(db, talkId).filter((m) => m.senderId === partner).length;
    const body = pool[Math.max(0, sent - 1) % pool.length] as string;
    this.write((next) => void next.messages.push({ id: newId(), talkId, senderId: partner, body, at: this.now().toISOString() }));
  }

  async markRead(talkId: string) {
    const db = this.read();
    const me = this.memberOf(db);
    const latest = this.messagesOf(db, talkId).at(-1)?.at;
    const talk = db.talks.find((t) => t.id === talkId && t.memberIds.includes(me.id));
    if (!latest || !talk || (talk.lastReadAt[me.id] ?? "") >= latest) return;
    this.write((next) => {
      const target = next.talks.find((t) => t.id === talkId);
      if (target) target.lastReadAt[me.id] = latest;
    });
  }

  // ---- 安全 ----

  async report(targetId: string, reason: ReportReason, detail: string) {
    this.write((db) => {
      const me = this.memberOf(db);
      if (!this.profileOf(db, targetId) || targetId === me.id) throw new AppError("通報の対象が見つかりません。");
      db.reports.push({ id: newId(), reporterId: me.id, targetId, reason, detail: detail.trim().slice(0, 500), at: this.now().toISOString(), status: "open" });
    });
  }

  async block(targetId: string) {
    this.write((db) => {
      const me = this.memberOf(db);
      const at = this.now().toISOString();
      if (!db.blocks.some((b) => b.fromId === me.id && b.toId === targetId)) db.blocks.push({ fromId: me.id, toId: targetId, at });
      for (const t of db.talks) if (t.memberIds.includes(me.id) && t.memberIds.includes(targetId)) t.closedAt ??= at;
    });
  }

  /** 解除しても、終わったトークは戻らない */
  async unblock(targetId: string) {
    this.write((db) => {
      const me = this.memberOf(db);
      db.blocks = db.blocks.filter((b) => !(b.fromId === me.id && b.toId === targetId));
    });
  }

  async listBlocked() {
    const db = this.read();
    const me = this.memberOf(db);
    return db.blocks.filter((b) => b.fromId === me.id).flatMap((b) => this.profileOf(db, b.toId) ?? []);
  }

  // ---- 広告 ----

  private runningAds(db: Db, placement: AdPlacement) {
    const today = dateKey(this.now());
    return db.ads.filter((ad) => ad.placement === placement && isAdRunning(ad, today));
  }

  async listRunningAds(placement: AdPlacement) {
    return this.runningAds(this.read(), placement);
  }

  async getAd(adId: string) {
    return this.read().ads.find((ad) => ad.id === adId) ?? null;
  }

  async recordAdEvent(adId: string, event: "impression" | "click") {
    const date = dateKey(this.now());
    this.write((db) => {
      const ad = db.ads.find((a) => a.id === adId);
      if (!ad || !isAdRunning(ad, date)) return;
      let row = db.adStats.find((s) => s.date === date && s.adId === adId);
      if (!row) db.adStats.push((row = { date, adId, impressions: 0, clicks: 0, revenue: 0 }));
      if (event === "impression") {
        row.impressions += 1;
        row.revenue += ad.cpm / 1000;
      } else {
        row.clicks += 1;
        row.revenue += ad.cpc;
      }
    });
  }

  // ---- 管理 ----

  async getOverview(): Promise<AdminOverview> {
    const db = this.read();
    this.requireAdmin(db);
    const month = dateKey(this.now()).slice(0, 7);
    const people = [...this.seeds, ...db.accounts.filter((a) => a.role === "member")];
    const months = [...new Set([...db.adStats.map((s) => s.date.slice(0, 7)), month])].sort().reverse();
    return {
      members: people.length,
      pendingPhotos: db.accounts.filter((a) => a.role === "member" && a.photo && !a.photoApproved).length,
      activeMembers: people.filter((p) => this.statusOf(db, p.id) === "active").length,
      newThisMonth: people.filter((p) => dateKey(new Date(p.createdAt)).startsWith(month)).length,
      talks: db.talks.filter((t) => !t.closedAt).length,
      openReports: db.reports.filter((r) => r.status === "open").length,
      revenue: revenueReport(db.ads, db.adStats, month, this.now()),
      monthlyTotals: months.map((m) => {
        const { impressions, clicks, performance, sponsor, total } = revenueReport(db.ads, db.adStats, m, this.now());
        return { month: m, impressions, clicks, performance, sponsor, total };
      }),
    };
  }

  async listMembers({ text, status, page }: MemberQuery) {
    const db = this.read();
    this.requireAdmin(db);
    const accounts = db.accounts.filter((a) => a.role === "member");
    const needle = text.trim();
    const matched = [...accounts, ...this.seeds].filter(
      (m) =>
        (status === "all" || this.statusOf(db, m.id) === status) &&
        (!needle || [m.nickname, m.id, ...m.topics.map((t) => TOPICS[t].label)].some((v) => v.includes(needle))),
    );
    const accountIds = new Set(accounts.map((a) => a.id));
    const rows = matched.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(
      (m): MemberRow => ({
        ...(this.profileOf(db, m.id) as PublicProfile),
        status: this.statusOf(db, m.id),
        createdAt: m.createdAt,
        isDemoAccount: accountIds.has(m.id),
        pendingPhoto: "photo" in m && !m.photoApproved ? (m.photo ?? null) : null,
        reportCount: db.reports.filter((r) => r.targetId === m.id).length,
      }),
    );
    return { rows, total: matched.length, pageSize: PAGE_SIZE };
  }

  private applyStatus(db: Db, memberId: string, status: MemberStatus) {
    const account = db.accounts.find((a) => a.id === memberId);
    if (account?.role === "admin") throw new AppError("管理者は利用停止にできません。");
    if (account) account.status = status;
    else {
      db.suspendedSeedIds = db.suspendedSeedIds.filter((id) => id !== memberId);
      if (status === "suspended") db.suspendedSeedIds.push(memberId);
    }
  }

  async setMemberStatus(memberId: string, status: MemberStatus) {
    this.write((db) => {
      this.requireAdmin(db);
      this.applyStatus(db, memberId, status);
    });
  }

  async reviewPhoto(memberId: string, approve: boolean) {
    this.write((db) => {
      this.requireAdmin(db);
      const account = db.accounts.find((a) => a.id === memberId);
      if (!account?.photo) throw new AppError("写真が見つかりません。");
      account.photoApproved = approve;
      if (!approve) account.photo = null;
    });
  }

  async listReports(): Promise<ReportView[]> {
    const db = this.read();
    this.requireAdmin(db);
    const name = (id: string) => this.profileOf(db, id)?.nickname ?? "退会済み";
    return db.reports
      .map((r) => ({ ...r, reporterName: name(r.reporterId), targetName: name(r.targetId) }))
      .sort((a, b) => Number(b.status === "open") - Number(a.status === "open") || b.at.localeCompare(a.at));
  }

  async resolveReport(reportId: string, result: "suspended" | "dismissed") {
    this.write((db) => {
      this.requireAdmin(db);
      const report = db.reports.find((r) => r.id === reportId);
      if (!report) throw new AppError("通報が見つかりません。");
      report.status = result;
      if (result === "suspended") this.applyStatus(db, report.targetId, "suspended");
    });
  }

  async listAds() {
    const db = this.read();
    this.requireAdmin(db);
    return adPerformance(db.ads, db.adStats, dateKey(this.now()).slice(0, 7), this.now());
  }

  async saveAd(input: AdInput, adId?: string) {
    const clean = { ...input, sponsor: input.sponsor.trim(), title: input.title.trim(), body: input.body.trim(), cta: input.cta.trim() };
    if (!clean.sponsor || !clean.title || !clean.cta) throw new AppError("企業名・見出し・ボタンの文言を入力してください。");
    if ([clean.cpm, clean.cpc, clean.monthlyFee].some((n) => !Number.isFinite(n) || n < 0)) throw new AppError("金額は0以上の数字で入力してください。");
    if (!isDateKey(clean.startDate) || !isDateKey(clean.endDate) || clean.startDate > clean.endDate) throw new AppError("掲載期間をご確認ください。");
    this.write((db) => {
      this.requireAdmin(db);
      if (!adId) {
        db.ads.push({ ...clean, id: newId(), status: "active" });
        return;
      }
      const ad = db.ads.find((a) => a.id === adId);
      if (!ad) throw new AppError("広告が見つかりません。");
      Object.assign(ad, clean);
    });
  }

  async setAdStatus(adId: string, status: Ad["status"]) {
    this.write((db) => {
      this.requireAdmin(db);
      const ad = db.ads.find((a) => a.id === adId);
      if (ad) ad.status = status;
    });
  }
}

function partnerId(talk: Talk, myId: string): string {
  return talk.memberIds[0] === myId ? talk.memberIds[1] : talk.memberIds[0];
}
