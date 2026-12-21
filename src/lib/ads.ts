import { MONTHLY_REVENUE_GOAL, SWIPES_PER_AD } from "./constants";
import { dateKey, daysInMonth, monthDays } from "./date";
import type { Ad, AdDailyStat } from "./types";

/** プロフィールを10人見るごとに1枚。見終えた回は二度出さない。 */
export function isSwipeAdDue(swipeCount: number, adShownAtCount: number): boolean {
  return swipeCount > 0 && swipeCount % SWIPES_PER_AD === 0 && adShownAtCount !== swipeCount;
}

export function isAdRunning(ad: Ad, today: string): boolean {
  return ad.status === "active" && ad.startDate <= today && today <= ad.endDate;
}

/** スポンサー契約料の1日分（月額 ÷ その月の日数） */
export function sponsorFeeOn(ad: Ad, date: string): number {
  if (date < ad.startDate || date > ad.endDate) return 0;
  return ad.monthlyFee / daysInMonth(date.slice(0, 7));
}

export interface DailyRevenue {
  date: string;
  impressions: number;
  clicks: number;
  performance: number;
  sponsor: number;
  total: number;
}

export interface RevenueReport {
  month: string;
  days: DailyRevenue[];
  impressions: number;
  clicks: number;
  performance: number;
  sponsor: number;
  total: number;
  /** 月末までの見込み */
  forecast: number;
  goal: number;
}

export function revenueReport(ads: Ad[], stats: AdDailyStat[], month: string, now: Date): RevenueReport {
  const today = dateKey(now);
  const byDate = new Map<string, AdDailyStat[]>();
  for (const s of stats) {
    if (!s.date.startsWith(month)) continue;
    byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  }
  const allDays = monthDays(month);
  const sponsorOn = (date: string) => ads.reduce((sum, ad) => sum + sponsorFeeOn(ad, date), 0);
  const days = allDays
    .filter((date) => date <= today)
    .map((date): DailyRevenue => {
      const rows = byDate.get(date) ?? [];
      const performance = rows.reduce((sum, r) => sum + r.revenue, 0);
      const sponsor = sponsorOn(date);
      return {
        date,
        impressions: rows.reduce((sum, r) => sum + r.impressions, 0),
        clicks: rows.reduce((sum, r) => sum + r.clicks, 0),
        performance,
        sponsor,
        total: performance + sponsor,
      };
    });
  const sum = (pick: (d: DailyRevenue) => number) => days.reduce((acc, d) => acc + pick(d), 0);
  const performance = sum((d) => d.performance);
  const sponsor = sum((d) => d.sponsor);

  // 途中の今日を除いた1日平均で、残りの日数分の変動収益を見込む
  const fullDays = days.filter((d) => d.date < today);
  const average = fullDays.length ? fullDays.reduce((acc, d) => acc + d.performance, 0) / fullDays.length : 0;
  const remaining = allDays.filter((date) => date > today);
  const todayPerformance = days.find((d) => d.date === today)?.performance ?? 0;
  const forecast =
    fullDays.reduce((acc, d) => acc + d.performance, 0) +
    (days.some((d) => d.date === today) ? Math.max(todayPerformance, average) : 0) +
    average * remaining.length +
    allDays.reduce((acc, date) => acc + sponsorOn(date), 0);

  return {
    month,
    days,
    impressions: sum((d) => d.impressions),
    clicks: sum((d) => d.clicks),
    performance,
    sponsor,
    total: performance + sponsor,
    forecast,
    goal: MONTHLY_REVENUE_GOAL,
  };
}

export interface AdPerformance {
  ad: Ad;
  impressions: number;
  clicks: number;
  revenue: number;
}

export function adPerformance(ads: Ad[], stats: AdDailyStat[], month: string, now: Date): AdPerformance[] {
  const today = dateKey(now);
  return ads.map((ad) => {
    const rows = stats.filter((s) => s.adId === ad.id && s.date.startsWith(month));
    const fee = monthDays(month).filter((d) => d <= today).reduce((sum, d) => sum + sponsorFeeOn(ad, d), 0);
    return {
      ad,
      impressions: rows.reduce((sum, r) => sum + r.impressions, 0),
      clicks: rows.reduce((sum, r) => sum + r.clicks, 0),
      revenue: rows.reduce((sum, r) => sum + r.revenue, 0) + fee,
    };
  });
}

export const yen = (value: number) => `¥${Math.round(value).toLocaleString("ja-JP")}`;
export const count = (value: number) => value.toLocaleString("ja-JP");
export const ctr = (clicks: number, impressions: number) =>
  impressions ? `${((clicks / impressions) * 100).toFixed(2)}%` : "—";
