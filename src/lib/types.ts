import type { AvatarId, Prefecture, TopicId } from "./constants";
import type { PhotoKind } from "./photo-file";

export type MemberStatus = "active" | "suspended";

/** 他の会員に見せてよい情報だけ。性別は聞かず、年齢は見せない。地域は本人が選んだ都道府県だけ。 */
export interface PublicProfile {
  id: string;
  nickname: string;
  avatar: AvatarId;
  /** 運営が確認した写真だけ。なければ avatar を表示する */
  photo: string | null;
  bio: string;
  topics: TopicId[];
  /** 任意。選んでいなければ null */
  prefecture: Prefecture | null;
}

export interface ProfileInput {
  nickname: string;
  /** 未登録の間は null */
  avatar: AvatarId | null;
  /** アイコンにする写真。なければ null */
  photo: string | null;
  bio: string;
  topics: TopicId[];
  /** 任意。選んでいなければ null */
  prefecture: Prefecture | null;
}

export interface Account extends ProfileInput {
  id: string;
  email: string;
  role: "member" | "admin";
  status: MemberStatus;
  /** 年齢確認だけに使い、ほかの会員には見せない */
  birthdate: string | null;
  ageVerifiedAt: string | null;
  createdAt: string;
  /** 運営が写真を確認したか。写真を変えると false に戻る */
  photoApproved: boolean;
  /** これまでにトークを申し込んだ・受けた数。広告を出す間隔に使う */
  talkCount: number;
  /** 今日使った回数。投稿を消しても戻らない */
  usage?: DailyUsage;
  /** 契約の情報。endsAt は解約したときだけ入る、使えなくなる日 */
  premium?: { since: string; endsAt: string | null };
}

export interface DailyUsage {
  date: string;
  talks: number;
  photos: number;
}

export interface Talk {
  id: string;
  topic: TopicId;
  memberIds: [string, string];
  createdAt: string;
  /** どちらかが終えた、またはブロックした日時 */
  closedAt: string | null;
  lastReadAt: Record<string, string>;
}

/** トークの申し込み。相手が OK したときだけトークになる。同じ相手には一度しか送れない */
export interface TalkRequest {
  id: string;
  fromId: string;
  toId: string;
  topic: TopicId;
  createdAt: string;
  /** declined は申し込んだ人に知らせず、期限まで「返事待ち」に見せる */
  status: "pending" | "accepted" | "declined" | "cancelled";
}

export interface RequestView {
  id: string;
  topic: TopicId;
  at: string;
  partner: PublicProfile;
}

/** 相手との今の関係。new のときだけ申し込める */
export type Relation =
  | { state: "new" | "sent" | "closed" }
  | { state: "received"; request: RequestView }
  | { state: "talking"; talkId: string };

export interface Message {
  id: string;
  talkId: string;
  senderId: string;
  body: string;
  at: string;
}

export interface TalkSummary {
  talk: Talk;
  partner: PublicProfile;
  lastMessage: Message | null;
  unread: number;
}

export interface TalkDetail {
  talk: Talk;
  partner: PublicProfile;
  messages: Message[];
}

export interface Thread {
  id: string;
  topic: TopicId;
  title: string;
  body: string;
  /** 添えた写真。なければ null */
  photo: string | null;
  /** 運営が写真を確認したか */
  photoApproved: boolean;
  authorId: string;
  createdAt: string;
  favoritedBy: string[];
}

export interface Post {
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  /** 添えた写真。なければ null */
  photo: string | null;
  /** 運営が写真を確認したか */
  photoApproved: boolean;
  at: string;
}

/** 掲示板の投稿の場所。postId が null ならスレッドそのもの */
export interface PostRef {
  threadId: string;
  postId: string | null;
}

export const THREAD_SORTS = { popular: "人気順", newest: "新着順", favorite: "お気に入り" } as const;
export type ThreadSort = keyof typeof THREAD_SORTS;

export interface ThreadInput {
  topic: TopicId;
  title: string;
  body: string;
  photo: string | null;
}

export interface ThreadSummary {
  /** photo は、許可済みか自分の投稿のときだけ入る */
  thread: Thread;
  author: PublicProfile;
  replies: number;
  lastAt: string;
  favorite: boolean;
  mine: boolean;
}

export interface ThreadDetail extends ThreadSummary {
  posts: { post: Post; author: PublicProfile; mine: boolean }[];
}

/** 運営の確認を待っている写真。id は会員・スレッド・返信の ID */
export interface PendingPhoto {
  kind: PhotoKind;
  id: string;
  photo: string;
  nickname: string;
  /** スレッドの題名か返信の文章。アイコンでは空 */
  title: string;
}

export const REPORT_REASONS = {
  dating: "出会い目的・会う約束の誘い",
  contact: "連絡先を聞く・送る",
  money: "ビジネスなどの勧誘・金銭の要求",
  harassment: "暴言・嫌がらせ",
  sexual: "性的に不適切な内容",
  underage: "18歳未満の疑い",
  other: "その他",
} as const;
export type ReportReason = keyof typeof REPORT_REASONS;

export interface Report {
  id: string;
  reporterId: string;
  targetId: string;
  reason: ReportReason;
  detail: string;
  at: string;
  /** 掲示板の投稿への通報だけが持つ。quote は通報した時点の文章 */
  post?: PostRef & { quote: string };
  status: "open" | "suspended" | "removed" | "dismissed";
}

export interface ReportView extends Report {
  reporterName: string;
  targetName: string;
}

export interface Block {
  fromId: string;
  toId: string;
  at: string;
}

export const AD_PLACEMENTS = {
  banner: "画面下部バナー",
  talk: "トーク開始前の広告",
  sponsor: "企業スポンサー",
} as const;
export type AdPlacement = keyof typeof AD_PLACEMENTS;

export const AD_ICONS = ["flower", "coffee", "film", "plane", "shirt", "utensils", "gem", "sparkles"] as const;
export type AdIcon = (typeof AD_ICONS)[number];

export interface AdInput {
  placement: AdPlacement;
  sponsor: string;
  title: string;
  body: string;
  cta: string;
  icon: AdIcon;
  /** 1,000回表示あたりの単価（円） */
  cpm: number;
  /** 1クリックあたりの単価（円） */
  cpc: number;
  /** 月額固定の契約料（円）。契約期間の日数で日割りする */
  monthlyFee: number;
  startDate: string;
  endDate: string;
}

export interface Ad extends AdInput {
  id: string;
  status: "active" | "paused";
}

/** 広告ごと・日ごとの集計。revenue は計測時点の単価で確定させた変動収益 */
export interface AdDailyStat {
  date: string;
  adId: string;
  impressions: number;
  clicks: number;
  revenue: number;
}

export interface MemberRow extends PublicProfile {
  status: MemberStatus;
  createdAt: string;
  isDemoAccount: boolean;
  reportCount: number;
}
