import type { AdPerformance, RevenueReport } from "../ads";
import type { Prefecture, TopicId } from "../constants";
import type { PhotoKind } from "../photo-file";
import type { PlanStatus } from "../plan";
import type {
  Account, Ad, AdInput, AdPlacement, MemberRow, MemberStatus, ProfileInput, PublicProfile,
  PendingPhoto, PostRef, Relation, ReportReason, ReportView, RequestView, Talk, TalkDetail, TalkSummary, ThreadDetail, ThreadInput, ThreadSort, ThreadSummary,
} from "../types";

/** 画面にそのまま表示できる日本語メッセージを持つエラー */
export class AppError extends Error {}

export interface SignUpInput {
  email: string;
  password: string;
  nickname: string;
  /** 招待された人だけが登録できる間に使う。試作品では使わない */
  inviteCode?: string;
}

export interface PushDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface StartedTalk {
  talk: Talk;
  /** トークへ進む前に見せる広告。出さない回は null */
  ad: Ad | null;
}

export interface MemberSearch {
  /** null はすべて */
  prefecture: Prefecture | null;
  topic: TopicId | null;
  limit: number;
}

export interface MemberQuery {
  text: string;
  status: MemberStatus | "all";
  page: number;
}

export interface AdminOverview {
  members: number;
  activeMembers: number;
  pendingPhotos: number;
  /** 会員が目標の人数になるまでの、全員無料の期間中か */
  campaign: boolean;
  /** 申し込んだ会員だけ。無料期間中の人は含まない */
  premiumMembers: number;
  newThisMonth: number;
  talks: number;
  openReports: number;
  revenue: RevenueReport;
  monthlyTotals: { month: string; impressions: number; clicks: number; performance: number; sponsor: number; total: number }[];
}

/**
 * 画面とデータ保存先の境界。画面はこのインターフェースだけを使う。
 * 試作品は LocalRepository（ブラウザ内保存）、本物のサーバーは SupabaseRepository。
 */
export interface KoiroRepository {
  /** データが変わったら呼ばれる。戻り値で購読を解除する */
  subscribe(listener: () => void): () => void;

  getMe(): Promise<Account | null>;
  /** confirm は、届いたメールのリンクを開くまで登録が終わらないとき */
  signUp(input: SignUpInput): Promise<"done" | "confirm">;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** パスワードを決め直すためのメールを送る */
  requestPasswordReset(email: string): Promise<void>;
  setPassword(password: string): Promise<void>;
  verifyAge(birthdate: string): Promise<void>;
  saveProfile(input: ProfileInput): Promise<void>;
  withdraw(): Promise<void>;

  /** 登録に招待コードが必要か */
  needsInvite(): Promise<boolean>;
  /** 問い合わせ先のメールアドレス。まだ決めていないときは null */
  getContact(): Promise<string | null>;

  /** 通知の登録に使う公開鍵。通知を使えないときは null */
  getPushKey(): Promise<string | null>;
  /** この端末で、お知らせ通知を受け取る。ログアウトすると外れる */
  savePush(device: PushDevice): Promise<void>;
  removePush(endpoint: string): Promise<void>;
  /** iPhone アプリの宛先。ログアウトすると外れる */
  saveAppDevice(token: string): Promise<void>;
  removeAppDevice(token: string): Promise<void>;

  getPlan(): Promise<PlanStatus>;
  /** 申し込む。解約済みで期間が残っていれば、解約を取り消す。試作品では決済をしない */
  startPremium(): Promise<void>;
  cancelPremium(): Promise<void>;

  /** total は、more が true なら「これ以上いる」という意味の数。
   * 都道府県と趣味でさがす。性別や年齢ではさがせない。前に話した人と、もう申し込んだ人は出ない */
  searchMembers(query: MemberSearch): Promise<{ rows: PublicProfile[]; total: number; more: boolean }>;
  getRelation(memberId: string): Promise<Relation>;
  /** トークを申し込む。相手が OK するまで始まらない。広告を出さない回は null を返す */
  requestTalk(memberId: string, topic: TopicId): Promise<Ad | null>;
  listRequests(): Promise<{ received: RequestView[]; sent: RequestView[] }>;
  acceptRequest(requestId: string): Promise<StartedTalk>;
  /** 断ったことは、申し込んだ人に知らせない */
  declineRequest(requestId: string): Promise<void>;
  cancelRequest(requestId: string): Promise<void>;
  endTalk(talkId: string): Promise<void>;
  listTalks(): Promise<TalkSummary[]>;
  getTalk(talkId: string): Promise<TalkDetail | null>;
  /** 連絡先らしい内容は送らずにエラーにする */
  sendMessage(talkId: string, body: string): Promise<void>;
  markRead(talkId: string): Promise<void>;

  /** 運営が毎日1つ出すお題。一覧とは別に、先頭に出す */
  getDailyThread(): Promise<ThreadSummary | null>;
  listThreads(sort: ThreadSort, text: string): Promise<ThreadSummary[]>;
  getThread(threadId: string): Promise<ThreadDetail | null>;
  createThread(input: ThreadInput): Promise<string>;
  addPost(threadId: string, body: string, photo?: string | null): Promise<void>;
  /** 自分の投稿だけを消せる。スレッドを消すと返信も消える */
  deletePost(ref: PostRef): Promise<void>;
  toggleFavorite(threadId: string): Promise<void>;

  report(targetId: string, reason: ReportReason, detail: string, post?: PostRef): Promise<void>;
  block(targetId: string): Promise<void>;
  unblock(targetId: string): Promise<void>;
  listBlocked(): Promise<PublicProfile[]>;

  listRunningAds(placement: AdPlacement): Promise<Ad[]>;
  getAd(adId: string): Promise<Ad | null>;
  recordAdEvent(adId: string, event: "impression" | "click"): Promise<void>;

  getOverview(): Promise<AdminOverview>;
  listMembers(query: MemberQuery): Promise<{ rows: MemberRow[]; total: number; pageSize: number }>;
  setMemberStatus(memberId: string, status: MemberStatus): Promise<void>;
  listPendingPhotos(): Promise<PendingPhoto[]>;
  /** 写真を許可するか、消す */
  reviewPhoto(kind: PhotoKind, id: string, approve: boolean): Promise<void>;
  listReports(): Promise<ReportView[]>;
  resolveReport(reportId: string, result: "suspended" | "removed" | "dismissed"): Promise<void>;
  listAds(): Promise<AdPerformance[]>;
  saveAd(input: AdInput, adId?: string): Promise<void>;
  setAdStatus(adId: string, status: Ad["status"]): Promise<void>;
}
