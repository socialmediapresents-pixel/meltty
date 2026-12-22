export type Gender = "female" | "male";
export type MemberStatus = "active" | "suspended";
export type SwipeKind = "like" | "skip";

/** 他の会員に見せてよい情報だけ。生年月日やメールアドレスは含めない。 */
export interface PublicProfile {
  id: string;
  nickname: string;
  gender: Gender;
  age: number;
  prefecture: string;
  job: string;
  bio: string;
  interests: string[];
  photos: string[];
}

export interface ProfileInput {
  nickname: string;
  prefecture: string;
  job: string;
  bio: string;
  interests: string[];
  photos: string[];
}

export interface DiscoverFilters {
  /** ""=全国 / "region:関東"=地方 / "東京都"=都道府県 */
  area: string;
  minAge: number;
  maxAge: number;
}

export interface Account extends ProfileInput {
  id: string;
  email: string;
  role: "member" | "admin";
  status: MemberStatus;
  gender: Gender;
  birthdate: string | null;
  ageVerifiedAt: string | null;
  createdAt: string;
  filters: DiscoverFilters;
  swipeCount: number;
  /** 最後にスワイプ広告を見終えたときの swipeCount */
  adShownAtCount: number;
}

export interface Swipe {
  fromId: string;
  toId: string;
  kind: SwipeKind;
  at: string;
}

export interface Match {
  id: string;
  memberIds: [string, string];
  createdAt: string;
  /** ブロックや退会で終了した日時 */
  closedAt: string | null;
  lastReadAt: Record<string, string>;
}

export interface Message {
  id: string;
  matchId: string;
  senderId: string;
  body: string;
  at: string;
  /** 通話の履歴だけが持つ。通話できた秒数で、つながらなければ null */
  callSeconds?: number | null;
}

export interface MatchSummary {
  match: Match;
  partner: PublicProfile;
  lastMessage: Message | null;
  unread: number;
}

export interface MatchDetail {
  match: Match;
  partner: PublicProfile;
  messages: Message[];
}

export const REPORT_REASONS = {
  money: "金銭の要求・勧誘",
  fake: "なりすまし・虚偽のプロフィール",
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
  status: "open" | "suspended" | "dismissed";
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
  swipe: "スワイプ広告",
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
