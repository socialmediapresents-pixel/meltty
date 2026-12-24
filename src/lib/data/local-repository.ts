import { adPerformance, isAdRunning, isTalkAdDue, revenueReport } from "../ads";
import {
  AVATARS, PREFECTURES, FREE_PHOTOS_PER_DAY, FREE_TALKS_PER_DAY, DEMO_EMAIL_DOMAIN, DEMO_PASSWORD, MAX_BIO, MAX_MESSAGE, MAX_NICKNAME, MAX_THREADS_PER_DAY, MAX_THREAD_TITLE, MAX_TOPICS, MAX_WAITING_REQUESTS, MEMBER_GOAL, MIN_AGE, PREMIUM_ENABLED, REQUEST_DAYS,
  TALKS_PER_AD, TOPICS, isTopic, type TopicId,
} from "../constants";
import { findContact, findSplitPhone, isSolicitation } from "../contact-guard";
import { OFFICIAL, dailyId, dailyThread } from "../daily";
import { ageOn, dateKey, isDateKey } from "../date";
import { isPhotoData, type PhotoKind } from "../photo-file";
import { LIMIT_HINT, nextRenewal, planStatus, usageOn } from "../plan";
import { createSeedAds, createSeedStats } from "../seed/ads";
import { createSeedBoard } from "../seed/board";
import { createSeedMembers, type SeedMember } from "../seed/members";
import type {
  Account, Ad, AdDailyStat, AdInput, AdPlacement, Block, MemberRow, MemberStatus, Message, ProfileInput,
  PendingPhoto, Post, PostRef, PublicProfile, Relation, Report, ReportReason, ReportView, RequestView, Talk, TalkDetail, TalkRequest, TalkSummary, Thread, ThreadDetail,
  ThreadInput, ThreadSort, ThreadSummary,
} from "../types";
import { AppError, type AdminOverview, type KoiroRepository, type MemberQuery, type MemberSearch, type SignUpInput, type StartedTalk } from "./repository";

export const STORAGE_KEY = "koiro-demo-v5";
const PAGE_SIZE = 20;

interface Db {
  sessionId: string | null;
  accounts: Account[];
  /** 管理者が凍結した架空会員 */
  suspendedSeedIds: string[];
  talks: Talk[];
  messages: Message[];
  requests: TalkRequest[];
  threads: Thread[];
  posts: Post[];
  blocks: Block[];
  reports: Report[];
  ads: Ad[];
  adStats: AdDailyStat[];
  /** 会員が目標の人数になり、全員無料の期間が終わったか。退会で人数が減っても戻さない */
  campaignEnded?: boolean;
}

export interface LocalRepositoryOptions {
  storage: Pick<Storage, "getItem" | "setItem">;
  now?: () => Date;
  members?: SeedMember[];
  replyDelayMs?: number;
  /** 会員がこの人数になるまで全員無料。Infinity なら終わらない */
  campaignGoal?: number;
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

function checkBoardText(text: string) {
  rejectContact(findContact(text));
  if (isSolicitation(text)) throw new AppError("恋人や会う相手の募集と、18歳未満と分かる内容は書けません。");
}

function removePost(db: Db, { threadId, postId }: PostRef) {
  if (postId) db.posts = db.posts.filter((p) => p.id !== postId);
  else {
    db.threads = db.threads.filter((t) => t.id !== threadId);
    db.posts = db.posts.filter((p) => p.threadId !== threadId);
  }
}

function demoAccount(id: string, patch: Partial<Account>): Account {
  return {
    id, email: `${id}@${DEMO_EMAIL_DOMAIN}`, role: "member", status: "active",
    birthdate: "1996-05-10", ageVerifiedAt: "2026-11-01T00:00:00.000Z", createdAt: "2026-11-01T00:00:00.000Z",
    nickname: "", avatar: null, photo: null, photoApproved: false, bio: "", topics: [], prefecture: null, talkCount: 0,
    ...patch,
  };
}

/** 返事のしかたを試せるよう、デモ会員に1件ずつ届けておく */
function createSeedRequests(now: Date): TalkRequest[] {
  const createdAt = new Date(now.getTime() - 40 * 60_000).toISOString();
  return [
    { id: "request-a", fromId: "seed-14", toId: "demo-a", topic: "food", createdAt, status: "pending" },
    { id: "request-b", fromId: "seed-15", toId: "demo-b", topic: "music", createdAt, status: "pending" },
  ];
}

function createDb(now: Date): Db {
  const ads = createSeedAds(now);
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  return {
    sessionId: null,
    accounts: [
      demoAccount("demo-a", { nickname: "ゆうき", avatar: "cat", topics: ["movie", "food"], bio: "デモ用の架空プロフィールです。" }),
      demoAccount("demo-b", { createdAt: now.toISOString(), nickname: "みづき", avatar: "moon", topics: ["book", "music"], bio: "デモ用の架空プロフィールです。" }),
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
    requests: createSeedRequests(now),
    ...createSeedBoard(now),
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
  private readonly campaignGoal: number;
  private readonly listeners = new Set<() => void>();
  private cache: { raw: string; db: Db } | null = null;

  constructor({ storage, now = () => new Date(), members = createSeedMembers(), replyDelayMs = 1800, campaignGoal = PREMIUM_ENABLED ? MEMBER_GOAL : Infinity }: LocalRepositoryOptions) {
    this.storage = storage;
    this.now = now;
    this.seeds = members;
    this.seedById = new Map(members.map((m) => [m.id, m]));
    this.replyDelayMs = replyDelayMs;
    this.campaignGoal = campaignGoal;
  }

  // ---- 保存と通知 ----

  /** 別タブの変更を取りこぼさないよう、毎回 storage の内容を正とする */
  private read(): Db {
    return this.withDaily(this.load());
  }

  /** 今日のお題がなければ足し、だれも使わなかった前のお題を片づける。次に何かを保存するとき一緒に残る */
  private withDaily(db: Db): Db {
    const today = dateKey(this.now());
    if (db.threads.some((t) => t.id === dailyId(today))) return db;
    const used = (t: Thread) => t.favoritedBy.length > 0 || db.posts.some((p) => p.threadId === t.id);
    db.threads = [...db.threads.filter((t) => t.authorId !== OFFICIAL.id || used(t)), dailyThread(today)];
    return db;
  }

  private load(): Db {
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
      db.requests ??= createSeedRequests(this.now()); // 申し込みの機能ができる前に保存されたデータ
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
    if (!this.isCampaign(db)) db.campaignEnded = true;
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
    if (me.status === "suspended") throw new AppError("このアカウントは、規約違反のため永久に凍結されています。");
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
    if (id === OFFICIAL.id) return OFFICIAL;
    const m = this.seedById.get(id) ?? db.accounts.find((a) => a.id === id && a.role === "member");
    if (!m) return null;
    return { id: m.id, nickname: m.nickname, avatar: m.avatar ?? "cloud", photo: "photo" in m && m.photoApproved ? m.photo : null, bio: m.bio, topics: m.topics, prefecture: m.prefecture ?? null };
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
    if (/運営|公式|koiro|コイロ/i.test(nickname.normalize("NFKC"))) throw new AppError("運営と間違えやすいニックネームは使えません。");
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
      if (account.status === "suspended") throw new AppError("このアカウントは、規約違反のため永久に凍結されています。");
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
    if (input.photo && !isPhotoData(input.photo, "icon")) throw new AppError("この写真は使えません。別の写真を選んでください。");
    if (bio.length > MAX_BIO) throw new AppError(`ひとことは${MAX_BIO}文字以内で入力してください。`);
    rejectContact(findContact(bio));
    if (input.topics.length > MAX_TOPICS || !input.topics.every(isTopic)) throw new AppError(`好きな話題は${MAX_TOPICS}個まで選べます。`);
    if (input.prefecture && !PREFECTURES.includes(input.prefecture)) throw new AppError("都道府県を選び直してください。");
    this.write((db) => {
      const me = this.accountOf(db);
      if (!me.ageVerifiedAt) throw new AppError("先に年齢確認を完了してください。");
      if (input.photo !== me.photo) me.photoApproved = false;
      Object.assign(me, { nickname, bio, avatar: input.avatar, photo: input.photo, topics: input.topics, prefecture: input.prefecture });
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
      db.requests = db.requests.filter((r) => !mine(r));
      for (const t of db.threads.filter((x) => x.authorId === me.id)) removePost(db, { threadId: t.id, postId: null });
      db.posts = db.posts.filter((p) => p.authorId !== me.id);
      for (const t of db.threads) t.favoritedBy = t.favoritedBy.filter((id) => id !== me.id);
      db.reports = db.reports.filter((r) => r.reporterId !== me.id && r.targetId !== me.id);
      db.sessionId = null;
    });
  }

  // ---- プラン ----

  async getPlan() {
    return this.planOf(this.read());
  }

  async startPremium() {
    this.write((db) => {
      const me = this.memberOf(db);
      const today = dateKey(this.now());
      const plan = planStatus(me, today, this.isCampaign(db));
      if (plan.campaign) throw new AppError("いまは全員無料です。申し込みはいりません。");
      if (plan.trial) throw new AppError("いまは無料期間中です。終わってから申し込めます。");
      if (plan.premium && me.premium) me.premium.endsAt = null;
      else me.premium = { since: today, endsAt: null };
    });
  }

  async cancelPremium() {
    this.write((db) => {
      const me = this.memberOf(db);
      const today = dateKey(this.now());
      const plan = planStatus(me, today, this.isCampaign(db));
      if (!me.premium || !plan.premium || plan.trial || plan.campaign) throw new AppError("プレミアムプランは利用していません。");
      me.premium.endsAt ??= nextRenewal(me.premium.since, today);
    });
  }

  private planOf(db: Db) {
    return planStatus(this.memberOf(db), dateKey(this.now()), this.isCampaign(db));
  }

  private isCampaign(db: Db) {
    return !db.campaignEnded && this.seeds.length + db.accounts.filter((a) => a.role === "member").length < this.campaignGoal;
  }

  private checkQuota(db: Db, me: Account, kind: "talks" | "photos") {
    const plan = planStatus(me, dateKey(this.now()), this.isCampaign(db));
    if (kind === "talks" && plan.talksLeft === 0) throw new AppError(`無料で送れるトークの申し込みは、1日${FREE_TALKS_PER_DAY}人までです。${LIMIT_HINT}`);
    if (kind === "photos" && plan.photosLeft === 0) throw new AppError(`無料で送れる写真は、1日${FREE_PHOTOS_PER_DAY}枚までです。${LIMIT_HINT}`);
  }

  private useQuota(db: Db, me: Account, kind: "talks" | "photos") {
    this.checkQuota(db, me, kind);
    const used = usageOn(me, dateKey(this.now()));
    me.usage = { ...used, [kind]: used[kind] + 1 };
  }

  // ---- トーク ----

  /** 申し込める会員。本人、前に話した人、やり取り中の人、ブロックした・された人、凍結された人を除く */
  private newPartners(db: Db, me: Account) {
    const met = new Set(db.talks.filter((t) => t.memberIds.includes(me.id)).map((t) => partnerId(t, me.id)));
    for (const r of db.requests) {
      if (r.fromId === me.id) met.add(r.toId);
      else if (r.toId === me.id && this.isWaiting(r)) met.add(r.fromId);
    }
    const members = db.accounts.filter((a) => a.role === "member" && a.ageVerifiedAt && a.avatar);
    return [...members, ...this.seeds].filter((m) => m.id !== me.id && !met.has(m.id) && !this.isBlocked(db, me.id, m.id) && this.statusOf(db, m.id) === "active");
  }

  private isFresh(r: TalkRequest) {
    return this.now().getTime() - Date.parse(r.createdAt) < REQUEST_DAYS * 86_400_000;
  }

  private isWaiting(r: TalkRequest) {
    return r.status === "pending" && this.isFresh(r);
  }

  /** 断られたことやブロックされたことが伝わらないよう、送った側には期限まで返事待ちに見せる */
  private sentRequests(db: Db, me: Account) {
    return db.requests.filter((r) => r.fromId === me.id && (r.status === "pending" || r.status === "declined") && this.isFresh(r)
      && this.statusOf(db, r.toId) === "active" && !db.blocks.some((b) => b.fromId === me.id && b.toId === r.toId));
  }

  private receivedRequests(db: Db, me: Account) {
    return db.requests.filter((r) => r.toId === me.id && this.isWaiting(r) && this.canSee(db, me, r.fromId));
  }

  private requestView(db: Db, r: TalkRequest, partner: string): RequestView[] {
    const profile = this.profileOf(db, partner);
    return profile ? [{ id: r.id, topic: r.topic, at: r.createdAt, partner: profile }] : [];
  }

  /** 申し込みと返事を3回するごとに1枚 */
  private countTalk(db: Db, me: Account): Ad | null {
    me.talkCount += 1;
    const ads = this.runningAds(db, "talk");
    return isTalkAdDue(me.talkCount) ? (ads[(me.talkCount / TALKS_PER_AD - 1) % ads.length] ?? null) : null;
  }

  async searchMembers({ prefecture, topic, limit }: MemberSearch) {
    const db = this.read();
    const found = this.newPartners(db, this.memberOf(db)).filter((m) => (!prefecture || m.prefecture === prefecture) && (!topic || m.topics.includes(topic)));
    return { rows: found.slice(0, limit).flatMap((m) => this.profileOf(db, m.id) ?? []), total: found.length };
  }

  async getRelation(memberId: string): Promise<Relation> {
    const db = this.read();
    const me = this.memberOf(db);
    const talk = db.talks.find((t) => t.memberIds.includes(me.id) && t.memberIds.includes(memberId) && !t.closedAt);
    if (talk && this.statusOf(db, memberId) === "active" && memberId !== me.id) return { state: "talking", talkId: talk.id };
    const [request] = this.receivedRequests(db, me).filter((r) => r.fromId === memberId).flatMap((r) => this.requestView(db, r, r.fromId));
    if (request) return { state: "received", request };
    if (this.sentRequests(db, me).some((r) => r.toId === memberId)) return { state: "sent" };
    return { state: this.newPartners(db, me).some((m) => m.id === memberId) ? "new" : "closed" };
  }

  async requestTalk(memberId: string, topic: TopicId) {
    if (!isTopic(topic)) throw new AppError("話題を選んでください。");
    const { id, ad } = this.write((db) => {
      const me = this.memberOf(db);
      if (!this.newPartners(db, me).some((m) => m.id === memberId)) throw new AppError("この人には、トークを申し込めません。");
      if (this.sentRequests(db, me).length >= MAX_WAITING_REQUESTS) throw new AppError(`返事を待てるのは、一度に${MAX_WAITING_REQUESTS}人までです。返事が来てから、またはどれかを取り消してから申し込んでください。`);
      this.useQuota(db, me, "talks");
      const request: TalkRequest = { id: newId(), fromId: me.id, toId: memberId, topic, createdAt: this.now().toISOString(), status: "pending" };
      db.requests.push(request);
      return { id: request.id, ad: this.countTalk(db, me) };
    });
    if (this.seedById.has(memberId)) setTimeout(() => this.autoAccept(id), this.replyDelayMs);
    return ad;
  }

  /** 架空会員は、申し込まれると必ず OK する。相手が人のときは動かない */
  private autoAccept(requestId: string) {
    const db = this.read();
    const request = db.requests.find((r) => r.id === requestId);
    if (!request || !this.isWaiting(request) || this.statusOf(db, request.toId) === "suspended") return;
    this.write((next) => void this.openNewTalk(next, next.requests.find((r) => r.id === requestId)!));
  }

  private openNewTalk(db: Db, request: TalkRequest): Talk {
    request.status = "accepted";
    const { topic, fromId, toId } = request;
    const at = this.now().toISOString();
    const talk: Talk = { id: newId(), topic, memberIds: [fromId, toId], createdAt: at, closedAt: null, lastReadAt: {} };
    db.talks.push(talk);
    const seed = [fromId, toId].find((id) => this.seedById.has(id));
    if (seed) db.messages.push({ id: newId(), talkId: talk.id, senderId: seed, body: TOPICS[topic].opener, at });
    return talk;
  }

  async listRequests() {
    const db = this.read();
    const me = this.memberOf(db);
    const newest = (a: RequestView, b: RequestView) => b.at.localeCompare(a.at);
    return {
      received: this.receivedRequests(db, me).flatMap((r) => this.requestView(db, r, r.fromId)).sort(newest),
      sent: this.sentRequests(db, me).flatMap((r) => this.requestView(db, r, r.toId)).sort(newest),
    };
  }

  private received(db: Db, me: Account, requestId: string): TalkRequest {
    const request = this.receivedRequests(db, me).find((r) => r.id === requestId);
    if (!request) throw new AppError("この申し込みは、もう受けられません。");
    return request;
  }

  async acceptRequest(requestId: string): Promise<StartedTalk> {
    return this.write((db) => {
      const me = this.memberOf(db);
      const talk = this.openNewTalk(db, this.received(db, me, requestId));
      return { talk, ad: this.countTalk(db, me) };
    });
  }

  async declineRequest(requestId: string) {
    this.write((db) => void (this.received(db, this.memberOf(db), requestId).status = "declined"));
  }

  async cancelRequest(requestId: string) {
    this.write((db) => {
      const request = this.sentRequests(db, this.memberOf(db)).find((r) => r.id === requestId);
      if (!request) throw new AppError("この申し込みは、もう取り消せません。");
      request.status = "cancelled";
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

  // ---- 掲示板 ----

  /** 凍結された人と、ブロックした・された人の投稿は出さない */
  private canSee(db: Db, me: Account, authorId: string) {
    return this.statusOf(db, authorId) === "active" && !this.isBlocked(db, me.id, authorId);
  }

  /** 許可前の写真は、投稿した本人にだけ見せる */
  private visiblePhoto(me: Account, item: Thread | Post) {
    return item.photo && (item.photoApproved || item.authorId === me.id) ? item.photo : null;
  }

  private threadView(db: Db, me: Account, thread: Thread): ThreadDetail | null {
    const author = this.profileOf(db, thread.authorId);
    if (!author || !this.canSee(db, me, author.id)) return null;
    const posts = db.posts.filter((p) => p.threadId === thread.id && this.canSee(db, me, p.authorId)).flatMap((post) => {
      const by = this.profileOf(db, post.authorId);
      return by ? [{ post: { ...post, photo: this.visiblePhoto(me, post) }, author: by, mine: post.authorId === me.id }] : [];
    });
    const mine = author.id === me.id;
    return {
      thread: { ...thread, photo: this.visiblePhoto(me, thread) }, author, posts, replies: posts.length, lastAt: posts.at(-1)?.post.at ?? thread.createdAt,
      favorite: thread.favoritedBy.includes(me.id), mine,
    };
  }

  async getDailyThread() {
    return this.getThread(dailyId(dateKey(this.now())));
  }

  async listThreads(sort: ThreadSort, text: string): Promise<ThreadSummary[]> {
    const db = this.read();
    const me = this.memberOf(db);
    const needle = text.trim().toLowerCase();
    // 今日のお題は先頭に別に出すので、さがしたときとお気に入りだけに入れる
    const pinned = sort !== "favorite" && !needle ? dailyId(dateKey(this.now())) : null;
    return db.threads
      .filter((t) => t.id !== pinned)
      .filter((t) => !needle || [t.title, t.body, TOPICS[t.topic].label].some((v) => v.toLowerCase().includes(needle)))
      .flatMap((t) => this.threadView(db, me, t) ?? [])
      .filter((t) => sort !== "favorite" || t.favorite)
      .sort((a, b) => (sort === "popular" ? b.replies - a.replies : 0) || b.thread.createdAt.localeCompare(a.thread.createdAt));
  }

  async getThread(threadId: string): Promise<ThreadDetail | null> {
    const db = this.read();
    const me = this.memberOf(db);
    const thread = db.threads.find((t) => t.id === threadId);
    return thread ? this.threadView(db, me, thread) : null;
  }

  private visibleThread(db: Db, me: Account, threadId: string): Thread {
    const thread = db.threads.find((t) => t.id === threadId);
    if (!thread || !this.canSee(db, me, thread.authorId)) throw new AppError("このスレッドは見られません。");
    return thread;
  }

  async createThread(input: ThreadInput) {
    const title = input.title.trim();
    const body = input.body.trim();
    if (!isTopic(input.topic)) throw new AppError("話題を選んでください。");
    if (!title || title.length > MAX_THREAD_TITLE) throw new AppError(`題名は1〜${MAX_THREAD_TITLE}文字で入力してください。`);
    if (!body || body.length > MAX_MESSAGE) throw new AppError(`本文は1〜${MAX_MESSAGE}文字で入力してください。`);
    checkBoardText(title);
    checkBoardText(body);
    if (input.photo && !isPhotoData(input.photo, "thread")) throw new AppError("この写真は使えません。別の写真を選んでください。");
    const thread = this.write((db) => {
      const me = this.memberOf(db);
      const today = dateKey(this.now());
      if (db.threads.filter((t) => t.authorId === me.id && dateKey(new Date(t.createdAt)) === today).length >= MAX_THREADS_PER_DAY) {
        throw new AppError(`スレッドを作れるのは1日${MAX_THREADS_PER_DAY}個までです。`);
      }
      if (input.photo) this.useQuota(db, me, "photos");
      const created: Thread = { id: newId(), topic: input.topic, title, body, photo: input.photo, photoApproved: false, authorId: me.id, createdAt: this.now().toISOString(), favoritedBy: [] };
      db.threads.push(created);
      return created;
    });
    setTimeout(() => this.autoPost(thread), this.replyDelayMs);
    return thread.id;
  }

  /** 新しいスレッドには、架空会員が1人だけ返信する */
  private autoPost(thread: Thread) {
    const db = this.read();
    const author = this.seeds.find((m) => m.topics.includes(thread.topic) && this.statusOf(db, m.id) === "active" && !this.isBlocked(db, m.id, thread.authorId));
    if (!author || !db.threads.some((t) => t.id === thread.id)) return;
    this.write((next) => void next.posts.push({ id: newId(), threadId: thread.id, authorId: author.id, body: "いいスレッドですね。みなさんの話も読みたいです。", photo: null, photoApproved: false, at: this.now().toISOString() }));
  }

  async addPost(threadId: string, body: string, photo: string | null = null) {
    const text = body.trim();
    if (!text) throw new AppError(photo ? "写真には、ひとこと添えてください。" : "返信を入力してください。");
    if (text.length > MAX_MESSAGE) throw new AppError(`返信は${MAX_MESSAGE}文字以内で入力してください。`);
    checkBoardText(text);
    if (photo && !isPhotoData(photo, "post")) throw new AppError("この写真は使えません。別の写真を選んでください。");
    this.write((db) => {
      const me = this.memberOf(db);
      this.visibleThread(db, me, threadId);
      rejectContact(findSplitPhone(db.posts.filter((p) => p.threadId === threadId && p.authorId === me.id).map((p) => p.body), text));
      if (photo) this.useQuota(db, me, "photos");
      db.posts.push({ id: newId(), threadId, authorId: me.id, body: text, photo, photoApproved: false, at: this.now().toISOString() });
    });
  }

  /** 投稿の作者と文章 */
  private postOf(db: Db, { threadId, postId }: PostRef) {
    const thread = db.threads.find((t) => t.id === threadId);
    if (!thread) return null;
    if (!postId) return { authorId: thread.authorId, text: `${thread.title}\n${thread.body}` };
    const post = db.posts.find((p) => p.id === postId && p.threadId === threadId);
    return post ? { authorId: post.authorId, text: post.body } : null;
  }

  async deletePost(ref: PostRef) {
    this.write((db) => {
      const me = this.memberOf(db);
      if (this.postOf(db, ref)?.authorId !== me.id) throw new AppError("自分の投稿だけを消せます。");
      removePost(db, ref);
    });
  }

  async toggleFavorite(threadId: string) {
    this.write((db) => {
      const me = this.memberOf(db);
      const thread = this.visibleThread(db, me, threadId);
      thread.favoritedBy = thread.favoritedBy.includes(me.id) ? thread.favoritedBy.filter((id) => id !== me.id) : [...thread.favoritedBy, me.id];
    });
  }

  // ---- 安全 ----

  async report(targetId: string, reason: ReportReason, detail: string, ref?: PostRef) {
    this.write((db) => {
      const me = this.memberOf(db);
      if (!this.profileOf(db, targetId) || targetId === me.id || targetId === OFFICIAL.id) throw new AppError("通報の対象が見つかりません。");
      const target = ref && this.postOf(db, ref);
      if (ref && target?.authorId !== targetId) throw new AppError("通報の対象が見つかりません。");
      const post = ref && target ? { post: { ...ref, quote: target.text } } : {};
      db.reports.push({ ...post, id: newId(), reporterId: me.id, targetId, reason, detail: detail.trim().slice(0, 500), at: this.now().toISOString(), status: "open" });
    });
  }

  async block(targetId: string) {
    if (targetId === OFFICIAL.id) throw new AppError("運営はブロックできません。");
    this.write((db) => {
      const me = this.memberOf(db);
      const at = this.now().toISOString();
      if (!db.blocks.some((b) => b.fromId === me.id && b.toId === targetId)) db.blocks.push({ fromId: me.id, toId: targetId, at });
      for (const t of db.talks) if (t.memberIds.includes(me.id) && t.memberIds.includes(targetId)) t.closedAt ??= at;
      for (const r of db.requests) if (r.status === "pending" && [r.fromId, r.toId].includes(me.id) && [r.fromId, r.toId].includes(targetId)) r.status = "declined";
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
      campaign: this.isCampaign(db),
      premiumMembers: db.accounts.filter((a) => {
        const plan = planStatus(a, dateKey(this.now()), this.isCampaign(db));
        return a.role === "member" && a.status === "active" && plan.premium && !plan.trial && !plan.campaign;
      }).length,
      pendingPhotos: this.pendingPhotos(db).length,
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
        reportCount: db.reports.filter((r) => r.targetId === m.id).length,
      }),
    );
    return { rows, total: matched.length, pageSize: PAGE_SIZE };
  }

  private applyStatus(db: Db, memberId: string, status: MemberStatus) {
    const account = db.accounts.find((a) => a.id === memberId);
    if (account?.role === "admin") throw new AppError("管理者は凍結できません。");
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

  private pendingPhotos(db: Db): PendingPhoto[] {
    const icons = db.accounts.flatMap((a) => (a.role === "member" && a.photo && !a.photoApproved ? [{ kind: "icon" as const, id: a.id, photo: a.photo, nickname: a.nickname, title: "" }] : []));
    const threads = db.threads.flatMap((t) => (t.photo && !t.photoApproved ? [{ kind: "thread" as const, id: t.id, photo: t.photo, nickname: this.profileOf(db, t.authorId)?.nickname ?? "", title: t.title }] : []));
    const posts = db.posts.flatMap((p) => (p.photo && !p.photoApproved ? [{ kind: "post" as const, id: p.id, photo: p.photo, nickname: this.profileOf(db, p.authorId)?.nickname ?? "", title: p.body }] : []));
    return [...icons, ...threads, ...posts];
  }

  async listPendingPhotos() {
    const db = this.read();
    this.requireAdmin(db);
    return this.pendingPhotos(db);
  }

  async reviewPhoto(kind: PhotoKind, id: string, approve: boolean) {
    this.write((db) => {
      this.requireAdmin(db);
      const rows: (Account | Thread | Post)[] = kind === "icon" ? db.accounts : kind === "thread" ? db.threads : db.posts;
      const target = rows.find((row) => row.id === id);
      if (!target?.photo) throw new AppError("写真が見つかりません。");
      target.photoApproved = approve;
      if (!approve) target.photo = null;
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

  async resolveReport(reportId: string, result: "suspended" | "removed" | "dismissed") {
    this.write((db) => {
      this.requireAdmin(db);
      const report = db.reports.find((r) => r.id === reportId);
      if (!report) throw new AppError("通報が見つかりません。");
      if (result === "removed" && !report.post) throw new AppError("消す投稿がありません。");
      report.status = result;
      if (report.post && result !== "dismissed") removePost(db, report.post);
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
