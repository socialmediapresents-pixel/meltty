import { adPerformance, isAdRunning, isSwipeAdDue, revenueReport } from "../ads";
import {
  DEMO_EMAIL_DOMAIN, DEMO_PASSWORD, INTERESTS, MAX_BIO, MAX_FILTER_AGE, MAX_INTERESTS, MAX_MESSAGE,
  MAX_NICKNAME, MAX_PHOTOS, MIN_AGE, PREFECTURES, SWIPES_PER_AD, prefecturesOf,
} from "../constants";
import { ageOn, dateKey, formatDuration, isDateKey } from "../date";
import { hash } from "../hash";
import { createSeedAds, createSeedStats } from "../seed/ads";
import { createSeedMembers, hasAiPhoto, type SeedMember } from "../seed/members";
import type {
  Account, Ad, AdDailyStat, AdInput, AdPlacement, Block, DiscoverFilters, Match, MatchDetail, MatchSummary,
  MemberRow, MemberStatus, Message, ProfileInput, PublicProfile, Report, ReportReason, ReportView, Swipe, SwipeKind,
} from "../types";
import { AppError, type AdminOverview, type Deck, type KoiroRepository, type MemberQuery, type SignUpInput } from "./repository";

export const STORAGE_KEY = "koiro-demo-v3";
const DECK_SIZE = 5;
const PAGE_SIZE = 20;
/** 架空会員がいいねを返してくれる割合（%） */
const LIKE_BACK_RATE = 45;

interface Db {
  sessionId: string | null;
  accounts: Account[];
  /** 管理者が利用停止にした架空会員 */
  suspendedSeedIds: string[];
  swipes: Swipe[];
  matches: Match[];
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
  "メッセージありがとうございます。お話しできてうれしいです。",
  "わかります。私も休日はそんな感じで過ごしています。",
  "いいですね。もう少し詳しく聞いてみたいです。",
  "それ、ずっと気になっていました。",
  "今日はのんびりしていました。そちらはどうでしたか？",
];
const ANSWERS = [
  "いい質問ですね。最近は近所の散歩にはまっています。",
  "そうですね、週末のほうがゆっくりお話しできそうです。",
  "甘いものなら何でも好きです。おすすめはありますか？",
];

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function demoAccount(id: string, patch: Partial<Account>): Account {
  return {
    id, email: `${id}@${DEMO_EMAIL_DOMAIN}`, role: "member", status: "active", gender: "male",
    birthdate: "1996-05-10", ageVerifiedAt: "2026-11-01T00:00:00.000Z", createdAt: "2026-11-01T00:00:00.000Z",
    nickname: "", prefecture: "", job: "", bio: "", interests: [], photos: [],
    filters: { area: "", minAge: 20, maxAge: 55 }, swipeCount: 0, adShownAtCount: 0,
    ...patch,
  };
}

function createDb(now: Date): Db {
  const ads = createSeedAds(now);
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  return {
    sessionId: null,
    accounts: [
      demoAccount("demo-male", {
        nickname: "ゆうき", prefecture: "東京都", job: "エンジニア", interests: ["カフェ巡り", "カメラ", "旅行"],
        bio: "デモ用の架空プロフィールです。写真を撮りながら街を歩くのが好きです。",
        photos: ["demo:photo:male-1", "demo:scene:city:901"],
      }),
      demoAccount("demo-female", {
        gender: "female", birthdate: "1998-09-20", nickname: "みづき", prefecture: "神奈川県", job: "デザイナー",
        interests: ["美術館", "料理", "映画"], bio: "デモ用の架空プロフィールです。週末は美術館かキッチンにいます。",
        photos: ["demo:photo:female-1", "demo:scene:flower:902"],
      }),
      demoAccount("admin", { role: "admin", nickname: "運営" }),
    ],
    suspendedSeedIds: [],
    swipes: [],
    matches: [
      { id: "match-m", memberIds: ["demo-male", "seed-12"], createdAt: at(180), closedAt: null, lastReadAt: {} },
      { id: "match-f", memberIds: ["demo-female", "seed-13"], createdAt: at(180), closedAt: null, lastReadAt: {} },
    ],
    messages: [
      { id: "message-m", matchId: "match-m", senderId: "seed-12", body: "マッチングありがとうございます。写真、とても素敵ですね。", at: at(120) },
      { id: "message-f", matchId: "match-f", senderId: "seed-13", body: "はじめまして。美術館がお好きなんですね。", at: at(120) },
    ],
    blocks: [],
    reports: [
      { id: "report-1", reporterId: "seed-20", targetId: "seed-41", reason: "money", detail: "投資の話を何度も持ちかけられました。（ダミーの通報です）", at: at(300), status: "open" },
      { id: "report-2", reporterId: "seed-33", targetId: "seed-58", reason: "fake", detail: "プロフィールの内容が会話と違っていました。（ダミーの通報です）", at: at(1500), status: "open" },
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
    if (me.role !== "member" || !me.ageVerifiedAt || !me.photos.length) throw new AppError("年齢確認とプロフィール登録を完了してください。");
    return me;
  }

  private requireAdmin(db: Db) {
    if (this.accountOf(db).role !== "admin") throw new AppError("管理者だけが利用できます。");
  }

  private profileOf(db: Db, id: string): PublicProfile | null {
    const m = this.seedById.get(id) ?? db.accounts.find((a) => a.id === id && a.role === "member");
    if (!m) return null;
    return {
      id: m.id, nickname: m.nickname, gender: m.gender, age: m.birthdate ? ageOn(m.birthdate, this.now()) : 0,
      prefecture: m.prefecture, job: m.job, bio: m.bio, interests: m.interests, photos: m.photos,
    };
  }

  private statusOf(db: Db, id: string): MemberStatus {
    if (db.suspendedSeedIds.includes(id)) return "suspended";
    return db.accounts.find((a) => a.id === id)?.status ?? "active";
  }

  private isBlocked(db: Db, a: string, b: string) {
    return db.blocks.some((x) => (x.fromId === a && x.toId === b) || (x.fromId === b && x.toId === a));
  }

  private openMatch(db: Db, me: Account, matchId: string): Match {
    const match = db.matches.find((m) => m.id === matchId && m.memberIds.includes(me.id) && !m.closedAt);
    if (!match || this.statusOf(db, partnerId(match, me.id)) === "suspended") throw new AppError("このチャットは利用できません。");
    return match;
  }

  // ---- 会員登録・ログイン ----

  async getMe() {
    const db = this.read();
    const me = db.accounts.find((a) => a.id === db.sessionId);
    return me && me.status === "active" ? me : null;
  }

  async signUp({ email, password, nickname, gender }: SignUpInput) {
    const address = email.trim().toLowerCase();
    if (!new RegExp(`^[a-z0-9._+-]+@${DEMO_EMAIL_DOMAIN.replace(".", "\\.")}$`).test(address)) {
      throw new AppError(`試作品では @${DEMO_EMAIL_DOMAIN} の架空アドレスだけを使えます。`);
    }
    if (password !== DEMO_PASSWORD) throw new AppError(`試作品のパスワードは ${DEMO_PASSWORD} で共通です。`);
    const name = nickname.trim();
    if (!name || name.length > MAX_NICKNAME) throw new AppError(`ニックネームは1〜${MAX_NICKNAME}文字で入力してください。`);
    this.write((db) => {
      if (db.accounts.some((a) => a.email === address)) throw new AppError("このメールアドレスは登録済みです。");
      const account = demoAccount(newId(), {
        email: address, nickname: name, gender, birthdate: null, ageVerifiedAt: null, createdAt: this.now().toISOString(),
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
    const nickname = input.nickname.trim();
    const bio = input.bio.trim();
    if (!nickname || nickname.length > MAX_NICKNAME) throw new AppError(`ニックネームは1〜${MAX_NICKNAME}文字で入力してください。`);
    if (!PREFECTURES.includes(input.prefecture)) throw new AppError("お住まいの地域を選んでください。");
    if (bio.length > MAX_BIO) throw new AppError(`自己紹介は${MAX_BIO}文字以内で入力してください。`);
    if (!input.photos.length) throw new AppError("写真を1枚以上選んでください。");
    if (input.photos.length > MAX_PHOTOS || input.photos.some((p) => !p.startsWith("demo:"))) throw new AppError("写真の選択内容をご確認ください。");
    if (input.interests.length > MAX_INTERESTS || input.interests.some((i) => !INTERESTS.includes(i))) throw new AppError(`趣味は${MAX_INTERESTS}個まで選べます。`);
    this.write((db) => {
      const me = this.accountOf(db);
      if (!me.ageVerifiedAt) throw new AppError("先に年齢確認を完了してください。");
      Object.assign(me, { nickname, bio, prefecture: input.prefecture, job: input.job.trim().slice(0, 20), interests: input.interests, photos: input.photos });
    });
  }

  /** 本人のデータと、本人が関わるやり取りをすべて消す */
  async withdraw() {
    this.write((db) => {
      const me = this.accountOf(db);
      if (me.role === "admin") throw new AppError("管理者アカウントは退会できません。");
      const closed = new Set(db.matches.filter((m) => m.memberIds.includes(me.id)).map((m) => m.id));
      const mine = (row: { fromId: string; toId: string }) => row.fromId === me.id || row.toId === me.id;
      db.accounts = db.accounts.filter((a) => a.id !== me.id);
      db.matches = db.matches.filter((m) => !closed.has(m.id));
      db.messages = db.messages.filter((m) => !closed.has(m.matchId));
      db.swipes = db.swipes.filter((s) => !mine(s));
      db.blocks = db.blocks.filter((b) => !mine(b));
      db.reports = db.reports.filter((r) => r.reporterId !== me.id && r.targetId !== me.id);
      db.sessionId = null;
    });
  }

  // ---- さがす ----

  async getDeck(): Promise<Deck> {
    const db = this.read();
    const me = this.memberOf(db);
    const hidden = new Set([
      me.id,
      ...db.suspendedSeedIds,
      ...db.swipes.filter((s) => s.fromId === me.id).map((s) => s.toId),
      ...db.matches.filter((m) => m.memberIds.includes(me.id)).map((m) => partnerId(m, me.id)),
      ...db.blocks.filter((b) => b.fromId === me.id || b.toId === me.id).map((b) => (b.fromId === me.id ? b.toId : b.fromId)),
    ]);
    const areas = prefecturesOf(me.filters.area);
    const wanted = (m: { id: string; gender: string; prefecture: string; birthdate: string | null }) => {
      if (m.gender === me.gender || hidden.has(m.id) || !m.birthdate) return false;
      if (areas && !areas.includes(m.prefecture)) return false;
      const age = ageOn(m.birthdate, this.now());
      // 上限の値は「それ以上」を含む
      return age >= me.filters.minAge && (me.filters.maxAge >= MAX_FILTER_AGE || age <= me.filters.maxAge);
    };
    const locals = db.accounts.filter((a) => a.role === "member" && a.status === "active" && a.photos.length > 0 && wanted(a));
    const seeds = this.seeds.filter(wanted).sort((a, b) => Number(hasAiPhoto(b)) - Number(hasAiPhoto(a)) || hash(me.id + a.id) - hash(me.id + b.id));
    const profiles = [...locals, ...seeds].slice(0, DECK_SIZE).map((m) => this.profileOf(db, m.id) as PublicProfile);

    const ads = this.runningAds(db, "swipe");
    const adAt = (n: number) => ads[(Math.floor(n / SWIPES_PER_AD) - 1) % ads.length] ?? null;
    return {
      swipeCount: me.swipeCount,
      profiles,
      ad: isSwipeAdDue(me.swipeCount, me.adShownAtCount) ? adAt(me.swipeCount) : null,
      upcomingAd: isSwipeAdDue(me.swipeCount + 1, me.adShownAtCount) ? adAt(me.swipeCount + 1) : null,
    };
  }

  async saveFilters(filters: DiscoverFilters) {
    if (filters.minAge < MIN_AGE || filters.minAge > filters.maxAge) throw new AppError("年齢の範囲をご確認ください。");
    this.write((db) => void (this.memberOf(db).filters = filters));
  }

  async swipe(targetId: string, kind: SwipeKind) {
    return this.write((db) => {
      const me = this.memberOf(db);
      const target = this.profileOf(db, targetId);
      if (!target || target.gender === me.gender || this.isBlocked(db, me.id, targetId) || this.statusOf(db, targetId) === "suspended") {
        throw new AppError("この相手は表示できなくなりました。");
      }
      if (db.swipes.some((s) => s.fromId === me.id && s.toId === targetId)) return { match: null };
      const at = this.now().toISOString();
      db.swipes.push({ fromId: me.id, toId: targetId, kind, at });
      me.swipeCount += 1;
      if (kind === "skip") return { match: null };

      const likedBack = this.seedById.has(targetId)
        ? hash(`${targetId}>${me.id}`) % 100 < LIKE_BACK_RATE
        : db.swipes.some((s) => s.fromId === targetId && s.toId === me.id && s.kind === "like");
      if (!likedBack) return { match: null };
      const existing = db.matches.find((m) => m.memberIds.includes(me.id) && m.memberIds.includes(targetId));
      if (existing) {
        existing.closedAt = null;
        return { match: existing };
      }
      const match: Match = { id: newId(), memberIds: [me.id, targetId], createdAt: at, closedAt: null, lastReadAt: {} };
      db.matches.push(match);
      return { match };
    });
  }

  async finishSwipeAd() {
    this.write((db) => {
      const me = this.memberOf(db);
      me.adShownAtCount = me.swipeCount;
    });
  }

  async resetSkips() {
    this.write((db) => {
      const me = this.memberOf(db);
      db.swipes = db.swipes.filter((s) => s.fromId !== me.id || s.kind === "like");
    });
  }

  // ---- マッチングとチャット ----

  private messagesOf(db: Db, matchId: string) {
    return db.messages.filter((m) => m.matchId === matchId);
  }

  async listMatches(): Promise<MatchSummary[]> {
    const db = this.read();
    const me = this.memberOf(db);
    return db.matches
      .filter((m) => m.memberIds.includes(me.id) && !m.closedAt && this.statusOf(db, partnerId(m, me.id)) === "active")
      .flatMap((match) => {
        const partner = this.profileOf(db, partnerId(match, me.id));
        if (!partner) return [];
        const messages = this.messagesOf(db, match.id);
        const readAt = match.lastReadAt[me.id] ?? "";
        return [{ match, partner, lastMessage: messages.at(-1) ?? null, unread: messages.filter((m) => m.senderId !== me.id && m.at > readAt).length }];
      })
      .sort((a, b) => (b.lastMessage?.at ?? b.match.createdAt).localeCompare(a.lastMessage?.at ?? a.match.createdAt));
  }

  async getMatch(matchId: string): Promise<MatchDetail | null> {
    const summary = (await this.listMatches()).find((s) => s.match.id === matchId);
    if (!summary) return null;
    return { match: summary.match, partner: summary.partner, messages: this.messagesOf(this.read(), matchId) };
  }

  async sendMessage(matchId: string, body: string) {
    const text = body.trim();
    if (!text) return;
    if (text.length > MAX_MESSAGE) throw new AppError(`メッセージは${MAX_MESSAGE}文字以内で入力してください。`);
    const partner = this.write((db) => {
      const me = this.memberOf(db);
      const match = this.openMatch(db, me, matchId);
      db.messages.push({ id: newId(), matchId, senderId: me.id, body: text, at: this.now().toISOString() });
      return partnerId(match, me.id);
    });
    if (this.seedById.has(partner)) setTimeout(() => this.autoReply(matchId, partner, text), this.replyDelayMs);
  }

  /** 架空会員からの自動返信。相手が人のときは動かない */
  private autoReply(matchId: string, partner: string, text: string) {
    const db = this.read();
    if (!db.matches.some((m) => m.id === matchId && !m.closedAt) || this.statusOf(db, partner) === "suspended") return;
    const pool = /[?？]/.test(text) ? ANSWERS : REPLIES;
    const body = pool[this.messagesOf(db, matchId).length % pool.length] as string;
    this.write((next) => void next.messages.push({ id: newId(), matchId, senderId: partner, body, at: this.now().toISOString() }));
  }

  async markRead(matchId: string) {
    const db = this.read();
    const me = this.memberOf(db);
    const latest = this.messagesOf(db, matchId).at(-1)?.at;
    const match = db.matches.find((m) => m.id === matchId && m.memberIds.includes(me.id));
    if (!latest || !match || (match.lastReadAt[me.id] ?? "") >= latest) return;
    this.write((next) => {
      const target = next.matches.find((m) => m.id === matchId);
      if (target) target.lastReadAt[me.id] = latest;
    });
  }

  /** 試作品では音声を送らない。架空会員は必ず出て、それ以外の相手は応答なしになる */
  async placeCall(matchId: string) {
    const db = this.read();
    const me = this.memberOf(db);
    const answered = this.seedById.has(partnerId(this.openMatch(db, me, matchId), me.id));
    await new Promise((resolve) => setTimeout(resolve, this.replyDelayMs * (answered ? 2 : 5)));
    return { answered };
  }

  async recordCall(matchId: string, seconds: number | null) {
    const callSeconds = seconds === null ? null : Math.max(0, Math.floor(seconds));
    this.write((db) => {
      const me = this.memberOf(db);
      this.openMatch(db, me, matchId);
      const body = callSeconds === null ? "音声通話（つながりませんでした）" : `音声通話 ${formatDuration(callSeconds)}`;
      db.messages.push({ id: newId(), matchId, senderId: me.id, body, at: this.now().toISOString(), callSeconds });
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
      for (const m of db.matches) if (m.memberIds.includes(me.id) && m.memberIds.includes(targetId)) m.closedAt ??= at;
    });
  }

  /** 解除してもチャットは戻らない。もう一度いいねし合えば再開できる */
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
      activeMembers: people.filter((p) => this.statusOf(db, p.id) === "active").length,
      newThisMonth: people.filter((p) => dateKey(new Date(p.createdAt)).startsWith(month)).length,
      matches: db.matches.filter((m) => !m.closedAt).length,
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
        (!needle || [m.nickname, m.id, m.prefecture].some((v) => v.includes(needle))),
    );
    const accountIds = new Set(accounts.map((a) => a.id));
    const rows = matched.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(
      (m): MemberRow => ({
        ...(this.profileOf(db, m.id) as PublicProfile),
        status: this.statusOf(db, m.id),
        createdAt: m.createdAt,
        isDemoAccount: accountIds.has(m.id),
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

function partnerId(match: Match, myId: string): string {
  return match.memberIds[0] === myId ? match.memberIds[1] : match.memberIds[0];
}
