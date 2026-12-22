import type { AdPerformance, RevenueReport } from "../ads";
import type {
  Account, Ad, AdInput, AdPlacement, DiscoverFilters, Gender, Match, MatchDetail, MatchSummary,
  MemberRow, MemberStatus, ProfileInput, PublicProfile, ReportReason, ReportView, SwipeKind,
} from "../types";

/** 画面にそのまま表示できる日本語メッセージを持つエラー */
export class AppError extends Error {}

export interface SignUpInput {
  email: string;
  password: string;
  nickname: string;
  gender: Gender;
}

export interface Deck {
  /** これまでにスワイプした人数。広告カードの識別に使う */
  swipeCount: number;
  profiles: PublicProfile[];
  /** 表示すべきスワイプ広告。いまはプロフィールの番なら null */
  ad: Ad | null;
  /** 次のプロフィールの直後に広告が入る場合の先読み用 */
  upcomingAd: Ad | null;
}

export interface MemberQuery {
  text: string;
  status: MemberStatus | "all";
  page: number;
}

export interface AdminOverview {
  members: number;
  activeMembers: number;
  newThisMonth: number;
  matches: number;
  openReports: number;
  revenue: RevenueReport;
  monthlyTotals: { month: string; impressions: number; clicks: number; performance: number; sponsor: number; total: number }[];
}

/**
 * 画面とデータ保存先の境界。画面はこのインターフェースだけを使う。
 * 試作品は LocalRepository（ブラウザ内保存）。将来は同じ形の Supabase 版に差し替える。
 */
export interface KoiroRepository {
  /** データが変わったら呼ばれる。戻り値で購読を解除する */
  subscribe(listener: () => void): () => void;

  getMe(): Promise<Account | null>;
  signUp(input: SignUpInput): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  verifyAge(birthdate: string): Promise<void>;
  saveProfile(input: ProfileInput): Promise<void>;
  withdraw(): Promise<void>;

  getDeck(): Promise<Deck>;
  saveFilters(filters: DiscoverFilters): Promise<void>;
  swipe(targetId: string, kind: SwipeKind): Promise<{ match: Match | null }>;
  finishSwipeAd(): Promise<void>;
  resetSkips(): Promise<void>;

  listMatches(): Promise<MatchSummary[]>;
  getMatch(matchId: string): Promise<MatchDetail | null>;
  sendMessage(matchId: string, body: string): Promise<void>;
  markRead(matchId: string): Promise<void>;
  /** 相手を呼び出し、出たか、応答がないまま終わったかが決まると返る */
  placeCall(matchId: string): Promise<{ answered: boolean }>;
  /** 通話の履歴をチャットに残す。つながらなかったときは null */
  recordCall(matchId: string, seconds: number | null): Promise<void>;

  report(targetId: string, reason: ReportReason, detail: string): Promise<void>;
  block(targetId: string): Promise<void>;
  unblock(targetId: string): Promise<void>;
  listBlocked(): Promise<PublicProfile[]>;

  listRunningAds(placement: AdPlacement): Promise<Ad[]>;
  getAd(adId: string): Promise<Ad | null>;
  recordAdEvent(adId: string, event: "impression" | "click"): Promise<void>;

  getOverview(): Promise<AdminOverview>;
  listMembers(query: MemberQuery): Promise<{ rows: MemberRow[]; total: number; pageSize: number }>;
  setMemberStatus(memberId: string, status: MemberStatus): Promise<void>;
  listReports(): Promise<ReportView[]>;
  resolveReport(reportId: string, result: "suspended" | "dismissed"): Promise<void>;
  listAds(): Promise<AdPerformance[]>;
  saveAd(input: AdInput, adId?: string): Promise<void>;
  setAdStatus(adId: string, status: Ad["status"]): Promise<void>;
}
