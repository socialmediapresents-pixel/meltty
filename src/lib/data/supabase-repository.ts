import type { SupabaseClient } from "@supabase/supabase-js";
import { adPerformance, isAdRunning, isTalkAdDue, revenueReport } from "../ads";
import { FREE_PHOTOS_PER_DAY, FREE_TALKS_PER_DAY, IS_APP, MAX_THREADS_PER_DAY, MAX_WAITING_REQUESTS, MIN_PASSWORD, SITE_URL, TALKS_PER_AD, TOPICS, TOPIC_IDS, isTopic, type AvatarId, type Prefecture, type TopicId } from "../constants";
import { findSplitPhone } from "../contact-guard";
import { OFFICIAL } from "../daily";
import { dateKey } from "../date";
import type { PhotoKind } from "../photo-file";
import { LIMIT_HINT, planStatus } from "../plan";
import { currentSubscription } from "../push-subscription";
import type {
  Account, Ad, AdDailyStat, AdIcon, AdInput, AdPlacement, MemberRow, MemberStatus, Message, PendingPhoto, PostRef, ProfileInput, PublicProfile,
  Relation, Report, ReportReason, ReportView, RequestView, Talk, TalkSummary, Thread, ThreadDetail, ThreadInput, ThreadSort, ThreadSummary,
} from "../types";
import { AppError, type AdminOverview, type KoiroRepository, type MemberQuery, type MemberSearch, type PushDevice, type SignUpInput, type StartedTalk } from "./repository";
import { UNDERAGE, checkAd, checkBirthdate, checkMessage, checkNickname, checkPost, checkProfile, checkThread, rejectContact } from "./validation";

const PAGE_SIZE = 20;
const MAX_ROWS = 1000;
const HISTORY = 300;
const PHOTO_SECONDS = 3600;
/** 申し込みや掲示板を見直す間隔。トークの新着は、これを待たずに届く */
const REFRESH_MS = 60_000;
const SUSPENDED = "このアカウントは、規約違反のため永久に凍結されています。";

interface ProfileRow { id: string; nickname: string; avatar: string; photo_path: string | null; bio: string; topics: string[]; prefecture: string | null }
interface TalkRow extends ProfileRow { talk_id: string; topic: string; started_at: string; last_id: number | null; last_sender: string; last_body: string; last_at: string; unread: number }
interface RequestRow extends ProfileRow { request_id: string; incoming: boolean; topic: string; requested_at: string }
interface ThreadRow { id: string; topic: string; title: string; body: string; reply_count: number; last_at: string; created_at: string; favorite: boolean; photo_path: string | null; photo_approved: boolean; author_id: string | null; nickname: string | null; avatar: string | null }
interface MemberDbRow extends Omit<ProfileRow, "nickname" | "avatar"> { nickname: string | null; avatar: string | null; photo_approved: boolean; status: MemberStatus; created_at: string; report_count: number; total: number }
interface AdRow { id: string; placement: AdPlacement; sponsor: string; title: string; body: string; cta: string; icon: string; cpm: number; cpc: number; monthly_fee: number; start_date: string; end_date: string; status: Ad["status"] }

type Failure = { message: string; code?: string } | null;

const toTopic = (value: string): TopicId => (isTopic(value) ? value : "chat");
const toIso = (value: string) => new Date(value).toISOString();
const toAd = (r: AdRow): Ad => ({
  id: r.id, placement: r.placement, sponsor: r.sponsor, title: r.title, body: r.body, cta: r.cta, icon: r.icon as AdIcon,
  cpm: Number(r.cpm), cpc: Number(r.cpc), monthlyFee: r.monthly_fee, startDate: r.start_date, endDate: r.end_date, status: r.status,
});
/** 検索の言葉を名前に含む話題 */
const topicsNamed = (text: string) => (text ? TOPIC_IDS.filter((id) => TOPICS[id].label.toLowerCase().includes(text.toLowerCase())) : []);

function toBlob(data: string): Blob {
  const bytes = Uint8Array.from(atob(data.slice(data.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: "image/jpeg" });
}

/** サーバーからのエラーを、画面に出せる日本語にする。refused は、許されていない操作だったときの文 */
function fail(error: NonNullable<Failure>, refused: string): never {
  const { message, code } = error;
  if (/fetch|network|load failed/i.test(message)) throw new AppError("通信できませんでした。電波の状態を確認して、もう一度お試しください。");
  if (message.includes("talk limit")) throw new AppError(`無料で送れるトークの申し込みは、1日${FREE_TALKS_PER_DAY}人までです。${LIMIT_HINT}`);
  if (message.includes("photo limit")) throw new AppError(`無料で送れる写真は、1日${FREE_PHOTOS_PER_DAY}枚までです。${LIMIT_HINT}`);
  if (message.includes("too many requests")) throw new AppError(`返事を待てるのは、一度に${MAX_WAITING_REQUESTS}人までです。返事が来てから、またはどれかを取り消してから申し込んでください。`);
  if (message.includes("too many threads")) throw new AppError(`スレッドを作れるのは1日${MAX_THREADS_PER_DAY}個までです。`);
  if (message.includes("too many reports")) throw new AppError("今日の通報が多すぎます。明日になってからお試しください。");
  if (code === "23514") throw new AppError("送れない言葉が入っています。連絡先や、会う相手の募集は書けません。");
  if (code === "PGRST301" || code === "PGRST303" || /jwt/i.test(message)) throw new AppError("ログインの期限が切れました。もう一度ログインしてください。");
  throw new AppError(refused);
}

/** 本物のサーバー（Supabase）版。権限の最後の確認は、必ずデータベース側で行う */
export class SupabaseRepository implements KoiroRepository {
  private readonly listeners = new Set<() => void>();
  private readonly photoUrls = new Map<string, { url: string; until: number }>();
  /** 運営が画面で見た写真の場所。見ている間に差し替わった写真を、誤って許可しないために使う */
  private readonly seenPhotos = new Map<string, string>();
  private userId: string | null | undefined;
  private channel: ReturnType<SupabaseClient["channel"]> | null = null;

  constructor(private readonly client: SupabaseClient, private readonly now: () => Date = () => new Date()) {
    client.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id ?? null;
      if (next === this.userId) return;
      this.userId = next;
      this.photoUrls.clear();
      this.seenPhotos.clear();
      // この中で client を続けて呼ぶと止まることがあるため、終わってから行う
      setTimeout(() => {
        this.listen();
        this.notify();
      }, 0);
    });
    if (typeof window !== "undefined") {
      const refresh = () => document.visibilityState === "visible" && this.notify();
      document.addEventListener("visibilitychange", refresh);
      window.addEventListener("online", refresh);
      setInterval(refresh, REFRESH_MS);
    }
  }

  // ---- 通知 ----

  private listen() {
    if (this.channel) void this.client.removeChannel(this.channel);
    this.channel = null;
    if (!this.userId) return;
    const changed = () => this.notify();
    this.channel = this.client.channel(`member-${this.userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, changed)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "talks" }, changed)
      .subscribe();
  }

  notify() {
    for (const listener of [...this.listeners]) listener();
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  // ---- 共通 ----

  private async myId(): Promise<string> {
    const { data } = await this.client.auth.getSession();
    if (!data.session) throw new AppError("ログインしてください。");
    return data.session.user.id;
  }

  private async rpc<T>(name: string, args: Record<string, unknown> = {}, refused = "この操作はできませんでした。もう一度お試しください。"): Promise<T> {
    const { data, error } = await this.client.rpc(name, args);
    if (error) fail(error, refused);
    return data as T;
  }

  private check<T>({ data, error }: { data: T; error: Failure }, refused = "この操作はできませんでした。もう一度お試しください。") {
    if (error) fail(error, refused);
    return data as NonNullable<T>;
  }

  /** 1回に返る上限をこえる表を、最後まで読む */
  private async readAll<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: Failure }>): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; ; from += MAX_ROWS) {
      const next = this.check(await page(from, from + MAX_ROWS - 1)) as T[];
      rows.push(...next);
      if (next.length < MAX_ROWS) return rows;
    }
  }

  // ---- 写真 ----

  /** 非公開の置き場所にある写真の、期限つきの URL。見る権限がなければ入らない */
  private async signPhotos(paths: (string | null)[]): Promise<Map<string, string>> {
    const now = this.now().getTime();
    const wanted = [...new Set(paths.filter((p): p is string => Boolean(p)))];
    const missing = wanted.filter((p) => (this.photoUrls.get(p)?.until ?? 0) < now);
    if (missing.length) {
      const { data } = await this.client.storage.from("photos").createSignedUrls(missing, PHOTO_SECONDS);
      for (const { path, signedUrl, error } of data ?? []) if (path && signedUrl && !error) this.photoUrls.set(path, { url: signedUrl, until: now + (PHOTO_SECONDS / 2) * 1000 });
    }
    return new Map(wanted.flatMap((p) => { const found = this.photoUrls.get(p); return found && found.until >= now ? [[p, found.url] as const] : []; }));
  }

  private async uploadPhoto(data: string): Promise<string> {
    const path = `${await this.myId()}/${crypto.randomUUID()}.jpg`;
    const { error } = await this.client.storage.from("photos").upload(path, toBlob(data), { contentType: "image/jpeg" });
    if (error) fail(error, "写真を送れませんでした。もう一度お試しください。");
    return path;
  }

  private async removePhotos(paths: (string | null)[]) {
    const targets = paths.filter((p): p is string => Boolean(p));
    if (targets.length) await this.client.storage.from("photos").remove(targets);
  }

  /** 写真を置いてから save を呼ぶ。保存できなかったら、置いた写真を片づける */
  private async withPhoto<T>(photo: string | null, save: (path: string | null) => Promise<T>): Promise<T> {
    const path = photo ? await this.uploadPhoto(photo) : null;
    try {
      return await save(path);
    } catch (e) {
      await this.removePhotos([path]);
      throw e;
    }
  }

  private toProfile(row: ProfileRow, urls: Map<string, string>): PublicProfile {
    return {
      id: row.id, nickname: row.nickname, avatar: row.avatar as AvatarId, photo: (row.photo_path && urls.get(row.photo_path)) || null,
      bio: row.bio, topics: row.topics.filter(isTopic), prefecture: row.prefecture as Prefecture | null,
    };
  }

  private async toProfiles(rows: ProfileRow[]) {
    const urls = await this.signPhotos(rows.map((r) => r.photo_path));
    return rows.map((r) => this.toProfile(r, urls));
  }

  // ---- 会員登録・ログイン ----

  async getMe(): Promise<Account | null> {
    const { data: { session } } = await this.client.auth.getSession();
    if (!session) return null;
    const id = session.user.id;
    const today = dateKey(this.now());
    const [account, profile, usage] = await Promise.all([
      this.client.from("accounts").select("role, status, birthdate, age_verified_at, talk_count, created_at").eq("id", id).maybeSingle(),
      this.client.from("profiles").select("nickname, avatar, photo_path, photo_approved, bio, topics, prefecture").eq("id", id).maybeSingle(),
      this.client.from("daily_usage").select("talks, photos").eq("member_id", id).eq("date", today).maybeSingle(),
    ]);
    const a = this.check(account);
    const p = this.check(profile);
    const used = this.check(usage);
    if (!a || a.status !== "active") return null;
    const photo = p?.photo_path ? ((await this.signPhotos([p.photo_path])).get(p.photo_path) ?? null) : null;
    return {
      id, email: session.user.email ?? "", role: a.role, status: a.status, birthdate: a.birthdate, ageVerifiedAt: a.age_verified_at, createdAt: a.created_at, talkCount: a.talk_count,
      nickname: p?.nickname ?? String(session.user.user_metadata.nickname ?? ""), avatar: (p?.avatar ?? null) as AvatarId | null, photo, photoApproved: p?.photo_approved ?? false,
      bio: p?.bio ?? "", topics: ((p?.topics ?? []) as string[]).filter(isTopic), prefecture: (p?.prefecture ?? null) as Prefecture | null,
      usage: { date: today, talks: used?.talks ?? 0, photos: used?.photos ?? 0 },
    };
  }

  private checkPassword(password: string) {
    if (password.length < MIN_PASSWORD) throw new AppError(`パスワードは${MIN_PASSWORD}文字以上にしてください。`);
  }

  private returnTo(path: string) {
    return typeof window === "undefined" ? undefined : `${IS_APP ? SITE_URL : window.location.origin}${path}`;
  }

  async signUp({ email, password, nickname, inviteCode = "" }: SignUpInput) {
    const name = checkNickname(nickname);
    this.checkPassword(password);
    const { data, error } = await this.client.auth.signUp({
      email: email.trim(), password, options: { data: { nickname: name, invite_code: inviteCode.trim() }, emailRedirectTo: this.returnTo("/login") },
    });
    if (error) {
      if (error.code === "user_already_exists") throw new AppError("このメールアドレスは登録済みです。");
      if (error.code === "weak_password") throw new AppError("もっと推測されにくいパスワードにしてください。");
      if (error.code === "email_address_invalid" || error.code === "validation_failed") throw new AppError("メールアドレスを確認してください。");
      if (error.status === 429) throw new AppError("登録の操作が続いています。しばらく待ってからお試しください。");
      fail(error, (await this.needsInvite().catch(() => false)) ? "登録できませんでした。招待コードを確認してください。" : "登録できませんでした。しばらく待ってからお試しください。");
    }
    return data.session ? "done" : "confirm";
  }

  async signIn(email: string, password: string) {
    const { data, error } = await this.client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      if (error.code === "email_not_confirmed") throw new AppError("届いたメールのリンクを開いて、登録を完了してください。");
      if (error.status === 429) throw new AppError("ログインの操作が続いています。しばらく待ってからお試しください。");
      fail(error, "メールアドレスまたはパスワードが違います。");
    }
    const { data: account } = await this.client.from("accounts").select("status").eq("id", data.user.id).maybeSingle();
    if (account?.status === "suspended") {
      await this.client.auth.signOut({ scope: "local" });
      throw new AppError(SUSPENDED);
    }
  }

  async needsInvite() {
    return this.rpc<boolean>("needs_invite");
  }

  async getContact() {
    return this.rpc<string | null>("contact_email");
  }

  async getPushKey() {
    // サーバーで初めて使うときだけ、鍵ができるまで少し待つ
    for (let i = 0; i < 5; i++) {
      const key = await this.rpc<string | null>("push_public_key");
      if (key) return key;
      await new Promise((done) => setTimeout(done, 1000));
    }
    return null;
  }

  async savePush({ endpoint, p256dh, auth }: PushDevice) {
    const { error } = await this.client.rpc("save_push", { device: endpoint, device_key: p256dh, device_auth: auth });
    if (!error) return;
    // 知らない通知サービスの端末
    if (error.code === "23514") throw new AppError("この端末では、通知を受け取れませんでした。");
    fail(error, "通知をオンにできませんでした。もう一度お試しください。");
  }

  async removePush(endpoint: string) {
    await this.rpc("remove_push", { device: endpoint });
  }

  async saveAppDevice(token: string) {
    const { error } = await this.client.rpc("save_app_device", { device: token });
    if (error?.code === "23514") throw new AppError("この端末では、通知を受け取れませんでした。");
    if (error) fail(error, "通知をオンにできませんでした。もう一度お試しください。");
  }

  async removeAppDevice(token: string) {
    await this.rpc("remove_app_device", { device: token });
  }

  /** ログアウトした端末に、前の人あての通知が届かないようにする。電波がなくても、端末側の登録は消える */
  private async forgetDevice() {
    if (IS_APP) {
      const { savedToken, forgetToken } = await import("../push-native");
      const token = savedToken();
      if (!token) return;
      await this.removeAppDevice(token).catch(() => undefined);
      return forgetToken().catch(() => undefined);
    }
    const subscription = await currentSubscription().catch(() => null);
    if (!subscription) return;
    await this.removePush(subscription.endpoint).catch(() => undefined);
    await subscription.unsubscribe().catch(() => undefined);
  }

  async signOut() {
    await this.forgetDevice();
    await this.client.auth.signOut({ scope: "local" });
  }

  async requestPasswordReset(email: string) {
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim(), { redirectTo: this.returnTo("/new-password") });
    if (error) fail(error, "メールを送れませんでした。しばらく待ってからお試しください。");
  }

  async setPassword(password: string) {
    this.checkPassword(password);
    const { error } = await this.client.auth.updateUser({ password });
    if (error?.code === "same_password") throw new AppError("前と違うパスワードにしてください。");
    if (error) fail(error, "変更できませんでした。もう一度、メールを送るところからお試しください。");
  }

  async verifyAge(birthdate: string) {
    checkBirthdate(birthdate, this.now());
    if (!(await this.rpc<boolean>("declare_age", { birth: birthdate }))) throw new AppError(UNDERAGE);
    this.notify();
  }

  async saveProfile(input: ProfileInput) {
    const me = await this.getMe();
    if (!me?.ageVerifiedAt) throw new AppError("先に年齢確認を完了してください。");
    const { nickname, bio, avatar, photo, topics, prefecture } = checkProfile(input, me.photo);
    const values = { nickname, bio, avatar, topics, prefecture };
    const { data: old } = await this.client.from("profiles").select("photo_path").eq("id", me.id).maybeSingle();
    const table = this.client.from("profiles");
    const save = async (patch: object) => void this.check(old
      ? await table.update({ ...values, ...patch }).eq("id", me.id)
      : await table.insert({ id: me.id, ...values, ...patch }), "保存できませんでした。もう一度お試しください。");
    if (photo === me.photo) await save({});
    else {
      await this.withPhoto(photo, (path) => save({ photo_path: path }));
      await this.removePhotos([old?.photo_path ?? null]);
    }
    this.notify();
  }

  /** 写真のファイルは、アカウントを消すと消せなくなるので先に消す */
  async withdraw() {
    const id = await this.myId();
    for (;;) {
      const files = this.check(await this.client.storage.from("photos").list(id, { limit: 100 }), "退会できませんでした。もう一度お試しください。");
      if (!files.length) break;
      this.check(await this.client.storage.from("photos").remove(files.map((f) => `${id}/${f.name}`)), "退会できませんでした。もう一度お試しください。");
    }
    await this.rpc("withdraw");
    await this.forgetDevice();
    await this.client.auth.signOut({ scope: "local" });
  }

  // ---- プラン ----

  async getPlan() {
    const [me, campaign] = await Promise.all([this.getMe(), this.rpc<boolean>("is_campaign")]);
    if (!me) throw new AppError("ログインしてください。");
    return planStatus(me, dateKey(this.now()), campaign);
  }

  async startPremium(): Promise<void> {
    throw new AppError("プレミアムプランは、まだ始まっていません。");
  }

  async cancelPremium(): Promise<void> {
    throw new AppError("プレミアムプランは、まだ始まっていません。");
  }

  // ---- トーク ----

  async searchMembers({ prefecture, topic, limit }: MemberSearch) {
    const rows = await this.rpc<ProfileRow[]>("search_members", { wanted_prefecture: prefecture, wanted_topic: topic, max_rows: limit + 1 });
    const shown = await this.toProfiles(rows.slice(0, limit));
    return { rows: shown, total: shown.length, more: rows.length > limit };
  }

  private async requestRows() {
    const rows = await this.rpc<RequestRow[]>("my_requests");
    const urls = await this.signPhotos(rows.map((r) => r.photo_path));
    return rows.map((r) => ({ incoming: r.incoming, view: { id: r.request_id, topic: toTopic(r.topic), at: r.requested_at, partner: this.toProfile(r, urls) } satisfies RequestView }));
  }

  async getRelation(memberId: string): Promise<Relation> {
    const [talks, requests, isNew] = await Promise.all([this.rpc<TalkRow[]>("talk_partners"), this.requestRows(), this.rpc<boolean>("is_new_partner", { member: memberId })]);
    const talk = talks.find((t) => t.id === memberId);
    if (talk) return { state: "talking", talkId: talk.talk_id };
    const request = requests.find((r) => r.view.partner.id === memberId);
    if (request) return request.incoming ? { state: "received", request: request.view } : { state: "sent" };
    return { state: isNew ? "new" : "closed" };
  }

  /** 申し込みと返事を3回するごとに1枚 */
  private async dueAd(): Promise<Ad | null> {
    const { data } = await this.client.from("accounts").select("talk_count").eq("id", await this.myId()).maybeSingle();
    if (!data || !isTalkAdDue(data.talk_count)) return null;
    const ads = await this.listRunningAds("talk");
    return ads[(data.talk_count / TALKS_PER_AD - 1) % ads.length] ?? null;
  }

  async requestTalk(memberId: string, topic: TopicId) {
    if (!isTopic(topic)) throw new AppError("話題を選んでください。");
    await this.rpc("request_talk", { target: memberId, wanted: topic }, "この人には、トークを申し込めません。");
    this.notify();
    return this.dueAd();
  }

  async listRequests() {
    const rows = await this.requestRows();
    return { received: rows.filter((r) => r.incoming).map((r) => r.view), sent: rows.filter((r) => !r.incoming).map((r) => r.view) };
  }

  async acceptRequest(requestId: string): Promise<StartedTalk> {
    const talkId = await this.rpc<string>("answer_request", { target_request: requestId, accept: true }, "この申し込みは、もう受けられません。");
    this.notify();
    const row = (await this.rpc<TalkRow[]>("talk_partners")).find((t) => t.talk_id === talkId);
    if (!row) throw new AppError("このトークは利用できません。");
    return { talk: this.toTalk(row, await this.myId()), ad: await this.dueAd() };
  }

  async declineRequest(requestId: string) {
    await this.rpc("answer_request", { target_request: requestId, accept: false }, "この申し込みは、もう受けられません。");
    this.notify();
  }

  async cancelRequest(requestId: string) {
    await this.rpc("cancel_request", { target_request: requestId }, "この申し込みは、もう取り消せません。");
    this.notify();
  }

  async endTalk(talkId: string) {
    await this.rpc("end_talk", { target_talk: talkId });
    this.notify();
  }

  private toTalk(r: TalkRow, me: string): Talk {
    return { id: r.talk_id, topic: toTopic(r.topic), memberIds: [me, r.id], createdAt: r.started_at, closedAt: null, lastReadAt: {} };
  }

  async listTalks(): Promise<TalkSummary[]> {
    const [me, rows] = await Promise.all([this.myId(), this.rpc<TalkRow[]>("talk_partners")]);
    const urls = await this.signPhotos(rows.map((r) => r.photo_path));
    return rows.map((r) => ({
      talk: this.toTalk(r, me), partner: this.toProfile(r, urls), unread: r.unread,
      lastMessage: r.last_id === null ? null : { id: String(r.last_id), talkId: r.talk_id, senderId: r.last_sender, body: r.last_body, at: r.last_at },
    }));
  }

  async getTalk(talkId: string) {
    const [talks, messages] = await Promise.all([
      this.listTalks(),
      this.client.from("messages").select("id, sender_id, body, created_at").eq("talk_id", talkId).order("id", { ascending: false }).limit(HISTORY),
    ]);
    const summary = talks.find((t) => t.talk.id === talkId);
    if (!summary) return null;
    const rows = this.check(messages).reverse();
    return { talk: summary.talk, partner: summary.partner, messages: rows.map((m): Message => ({ id: String(m.id), talkId, senderId: m.sender_id, body: m.body, at: m.created_at })) };
  }

  /** 番号を数回に分けて送っていないか、自分の直前の発言とつなげて確かめる */
  private async checkSplit(rows: PromiseLike<{ data: { body: string }[] | null; error: Failure }>, text: string) {
    rejectContact(findSplitPhone(this.check(await rows).map((r) => r.body).reverse(), text));
  }

  async sendMessage(talkId: string, body: string) {
    const text = checkMessage(body);
    if (!text) return;
    const me = await this.myId();
    await this.checkSplit(this.client.from("messages").select("body").eq("talk_id", talkId).eq("sender_id", me).order("id", { ascending: false }).limit(12), text);
    this.check(await this.client.from("messages").insert({ talk_id: talkId, sender_id: me, body: text }), "このトークは利用できません。");
    this.notify();
  }

  async markRead(talkId: string) {
    if (await this.rpc<boolean>("mark_read", { target_talk: talkId })) this.notify();
  }

  // ---- 掲示板 ----

  private toThread(r: ThreadRow, me: string, urls: Map<string, string>): ThreadSummary {
    const official = !r.author_id;
    const authorId = r.author_id ?? OFFICIAL.id;
    const thread: Thread = {
      id: r.id, topic: toTopic(r.topic), title: r.title, body: r.body, photo: (r.photo_path && urls.get(r.photo_path)) || null, photoApproved: r.photo_approved,
      authorId, createdAt: toIso(r.created_at), favoritedBy: r.favorite ? [me] : [],
    };
    const author = official ? OFFICIAL : { id: authorId, nickname: r.nickname ?? "", avatar: r.avatar as AvatarId, photo: null, bio: "", topics: [], prefecture: null };
    return { thread, author, replies: r.reply_count, lastAt: toIso(r.last_at), favorite: r.favorite, mine: authorId === me };
  }

  private async threads(args: Record<string, unknown>): Promise<ThreadSummary[]> {
    const [me, rows] = await Promise.all([this.myId(), this.rpc<ThreadRow[]>("list_threads", args)]);
    const urls = await this.signPhotos(rows.map((r) => r.photo_path));
    return rows.map((r) => this.toThread(r, me, urls));
  }

  private async summaryOf(threadId: string) {
    return (await this.threads({ sort: "newest", only_thread: threadId }))[0] ?? null;
  }

  async getDailyThread() {
    const id = await this.rpc<string | null>("daily_thread");
    return id ? this.summaryOf(id) : null;
  }

  async listThreads(sort: ThreadSort, text: string) {
    const search = text.trim();
    return this.threads({ sort, search, search_topics: topicsNamed(search) });
  }

  async getThread(threadId: string): Promise<ThreadDetail | null> {
    if (!/^[0-9a-f-]{36}$/i.test(threadId)) return null;
    const [me, summary, posts, authorRows, photos] = await Promise.all([
      this.myId(),
      this.summaryOf(threadId),
      this.client.from("posts").select("id, author_id, body, created_at").eq("thread_id", threadId).order("id", { ascending: false }).limit(HISTORY),
      this.rpc<ProfileRow[]>("thread_authors", { target_thread: threadId }),
      this.rpc<{ post_id: number; photo_path: string; photo_approved: boolean }[]>("post_photos", { target_thread: threadId }),
    ]);
    if (!summary) return null;
    const urls = await this.signPhotos([...authorRows, ...photos].map((r) => r.photo_path));
    const authors = new Map(authorRows.map((r) => [r.id, this.toProfile(r, urls)]));
    const photoOf = new Map(photos.map((p) => [p.post_id, p]));
    return {
      ...summary,
      author: authors.get(summary.author.id) ?? summary.author,
      posts: this.check(posts).reverse().flatMap((r) => {
        const author = authors.get(r.author_id);
        const photo = photoOf.get(r.id);
        return author ? [{
          post: { id: String(r.id), threadId, authorId: r.author_id, body: r.body, photo: (photo && urls.get(photo.photo_path)) ?? null, photoApproved: photo?.photo_approved ?? false, at: toIso(r.created_at) },
          author, mine: r.author_id === me,
        }] : [];
      }),
    };
  }

  async createThread(input: ThreadInput) {
    const { topic, title, body, photo } = checkThread(input);
    const author_id = await this.myId();
    const row = await this.withPhoto(photo, async (photo_path) =>
      this.check(await this.client.from("threads").insert({ topic, title, body, author_id, photo_path }).select("id").single(), "スレッドを作れませんでした。もう一度お試しください。"));
    this.notify();
    return row.id as string;
  }

  async addPost(threadId: string, body: string, photo: string | null = null) {
    const text = checkPost(body, photo);
    const author_id = await this.myId();
    await this.checkSplit(this.client.from("posts").select("body").eq("thread_id", threadId).eq("author_id", author_id).order("id", { ascending: false }).limit(12), text);
    await this.withPhoto(photo, async (photo_path) =>
      void this.check(await this.client.from("posts").insert({ thread_id: threadId, author_id, body: text, photo_path }), "このスレッドは見られません。"));
    this.notify();
  }

  async deletePost({ threadId, postId }: PostRef) {
    const me = await this.myId();
    const path = postId
      ? (await this.rpc<{ post_id: number; photo_path: string }[]>("post_photos", { target_thread: threadId })).find((p) => String(p.post_id) === postId)?.photo_path
      : await this.rpc<string | null>("thread_photo", { target_thread: threadId });
    const { count, error } = postId
      ? await this.client.from("posts").delete({ count: "exact" }).eq("id", postId).eq("author_id", me)
      : await this.client.from("threads").delete({ count: "exact" }).eq("id", threadId).eq("author_id", me);
    if (error) fail(error, "消せませんでした。もう一度お試しください。");
    if (!count) throw new AppError("自分の投稿だけを消せます。");
    await this.removePhotos([path ?? null]);
    this.notify();
  }

  async toggleFavorite(threadId: string) {
    const member_id = await this.myId();
    const { count, error } = await this.client.from("favorites").delete({ count: "exact" }).eq("member_id", member_id).eq("thread_id", threadId);
    if (error) fail(error, "もう一度お試しください。");
    if (!count) this.check(await this.client.from("favorites").insert({ member_id, thread_id: threadId }), "このスレッドは見られません。");
    this.notify();
  }

  // ---- 安全 ----

  async report(targetId: string, reason: ReportReason, detail: string, post?: PostRef) {
    await this.rpc("send_report", { target: targetId, why: reason, note: detail, target_thread: post?.threadId ?? null, target_post: post?.postId ? Number(post.postId) : null }, "通報の対象が見つかりません。");
  }

  async block(targetId: string) {
    const { error } = await this.client.from("blocks").insert({ from_id: await this.myId(), to_id: targetId });
    if (error && error.code !== "23505") fail(error, "ブロックできませんでした。もう一度お試しください。");
    this.notify();
  }

  async unblock(targetId: string) {
    this.check(await this.client.from("blocks").delete().eq("from_id", await this.myId()).eq("to_id", targetId));
    this.notify();
  }

  async listBlocked() {
    return this.toProfiles(await this.rpc<ProfileRow[]>("blocked_members"));
  }

  // ---- 広告 ----

  private async ads(): Promise<Ad[]> {
    return (this.check(await this.client.from("ads").select("*").order("start_date").order("id")) as AdRow[]).map(toAd);
  }

  async listRunningAds(placement: AdPlacement) {
    const today = dateKey(this.now());
    return (await this.ads()).filter((ad) => ad.placement === placement && isAdRunning(ad, today));
  }

  async getAd(adId: string) {
    return (await this.ads()).find((ad) => ad.id === adId) ?? null;
  }

  async recordAdEvent(adId: string, event: "impression" | "click") {
    await this.client.rpc("record_ad_event", { target_ad: adId, event });
  }

  // ---- 管理 ----

  private async adStats(from: string): Promise<AdDailyStat[]> {
    const rows = await this.readAll<{ date: string; ad_id: string; impressions: number; clicks: number; revenue: number }>((start, end) =>
      this.client.from("ad_daily_stats").select("*").gte("date", from).order("date").order("ad_id").range(start, end));
    return rows.map((r) => ({ date: r.date, adId: r.ad_id, impressions: r.impressions, clicks: r.clicks, revenue: Number(r.revenue) }));
  }

  async getOverview(): Promise<AdminOverview> {
    type Counts = Omit<AdminOverview, "revenue" | "monthlyTotals">;
    const now = this.now();
    const month = dateKey(now).slice(0, 7);
    const [counts, ads, stats] = await Promise.all([this.rpc<Counts>("admin_overview", {}, "管理者だけが利用できます。"), this.ads(), this.adStats("2000-01-01")]);
    const months = [...new Set([...stats.map((s) => s.date.slice(0, 7)), month])].sort().reverse();
    return {
      ...counts,
      revenue: revenueReport(ads, stats, month, now),
      monthlyTotals: months.map((m) => {
        const { impressions, clicks, performance, sponsor, total } = revenueReport(ads, stats, m, now);
        return { month: m, impressions, clicks, performance, sponsor, total };
      }),
    };
  }

  async listMembers({ text, status, page }: MemberQuery) {
    const search = text.trim();
    const rows = await this.rpc<MemberDbRow[]>("admin_members", { search, wanted_status: status, search_topics: topicsNamed(search), page_no: page });
    const urls = await this.signPhotos(rows.map((r) => (r.photo_approved ? r.photo_path : null)));
    for (const r of rows) if (r.photo_path && r.photo_approved) this.seenPhotos.set(`icon:${r.id}`, r.photo_path);
    return {
      rows: rows.map((r): MemberRow => ({
        ...this.toProfile({ ...r, nickname: r.nickname ?? "（登録の途中）", avatar: r.avatar ?? "cloud" }, urls),
        status: r.status, createdAt: r.created_at, isDemoAccount: false, reportCount: r.report_count,
      })),
      total: rows[0]?.total ?? 0,
      pageSize: PAGE_SIZE,
    };
  }

  async setMemberStatus(memberId: string, status: MemberStatus) {
    const { count, error } = await this.client.from("accounts").update({ status }, { count: "exact" }).eq("id", memberId);
    if (error) fail(error, "変更できませんでした。");
    if (!count) throw new AppError("この会員の状態は変えられません。");
    this.notify();
  }

  async listPendingPhotos(): Promise<PendingPhoto[]> {
    const rows = await this.rpc<{ kind: PhotoKind; id: string; photo_path: string; nickname: string; title: string }[]>("pending_photos");
    const urls = await this.signPhotos(rows.map((r) => r.photo_path));
    return rows.flatMap((r) => {
      const photo = urls.get(r.photo_path);
      if (photo) this.seenPhotos.set(`${r.kind}:${r.id}`, r.photo_path);
      return photo ? [{ kind: r.kind, id: r.id, photo, nickname: r.nickname, title: r.title }] : [];
    });
  }

  async reviewPhoto(kind: PhotoKind, id: string, approve: boolean) {
    const path = this.seenPhotos.get(`${kind}:${id}`);
    if (!path) throw new AppError("写真が見つかりません。");
    const [name, key, target] = { icon: ["review_photo", "member", id], thread: ["review_thread_photo", "target_thread", id], post: ["review_post_photo", "target_post", Number(id)] }[kind] as [string, string, string | number];
    await this.rpc(name, { [key]: target, seen_path: path, approve }, "管理者だけが利用できます。");
    if (!approve) await this.removePhotos([path]);
    this.notify();
  }

  async listReports(): Promise<ReportView[]> {
    const rows = this.check(await this.client.from("reports").select("*").order("created_at", { ascending: false }).limit(200));
    const ids = [...new Set(rows.flatMap((r) => [r.reporter_id, r.target_id]).filter(Boolean))];
    const names = new Map(this.check(await this.client.from("profiles").select("id, nickname").in("id", ids)).map((p) => [p.id, p.nickname as string]));
    const name = (id: string | null) => names.get(id ?? "") ?? "退会済み";
    return rows
      .map((r): ReportView => {
        const post = r.quote === null ? {} : { post: { threadId: r.thread_id ?? "", postId: r.post_id === null ? null : String(r.post_id), quote: r.quote } };
        const report: Report = { id: r.id, reporterId: r.reporter_id ?? "", targetId: r.target_id ?? "", reason: r.reason, detail: r.detail, at: r.created_at, status: r.status, ...post };
        return { ...report, reporterName: name(r.reporter_id), targetName: name(r.target_id) };
      })
      .sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
  }

  async resolveReport(reportId: string, result: "suspended" | "removed" | "dismissed") {
    await this.rpc("resolve_report", { target_report: reportId, result }, "この通報は処理できませんでした。");
    this.notify();
  }

  async listAds() {
    const month = dateKey(this.now()).slice(0, 7);
    const [ads, stats] = await Promise.all([this.ads(), this.adStats(`${month}-01`)]);
    return adPerformance(ads, stats, month, this.now());
  }

  async saveAd(input: AdInput, adId?: string) {
    const { placement, sponsor, title, body, cta, icon, cpm, cpc, monthlyFee, startDate, endDate } = checkAd(input);
    const values = { placement, sponsor, title, body, cta, icon, cpm, cpc, monthly_fee: monthlyFee, start_date: startDate, end_date: endDate };
    const table = this.client.from("ads");
    this.check(adId ? await table.update(values).eq("id", adId) : await table.insert(values), "広告を保存できませんでした。");
    this.notify();
  }

  async setAdStatus(adId: string, status: Ad["status"]) {
    this.check(await this.client.from("ads").update({ status }).eq("id", adId));
    this.notify();
  }
}
