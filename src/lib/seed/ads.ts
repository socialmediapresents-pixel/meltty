import { addDays, dateKey } from "../date";
import { seededRandom } from "../hash";
import type { Ad, AdDailyStat } from "../types";

/** 企業名・商品名はすべて架空。 */
export function createSeedAds(now: Date): Ad[] {
  const startDate = addDays(dateKey(now), -75);
  const endDate = addDays(dateKey(now), 365);
  const base = { startDate, endDate, status: "active" as const };
  const banner = { ...base, placement: "banner" as const, cpm: 120, cpc: 15, monthlyFee: 0 };
  const swipe = { ...base, placement: "swipe" as const, cpm: 400, cpc: 30, monthlyFee: 0 };
  const sponsor = { ...base, placement: "sponsor" as const, cpm: 0, cpc: 0 };
  return [
    { ...banner, id: "ad-1", sponsor: "花屋ルミエ", title: "はじめての待ち合わせに、小さな花束を", body: "500円から選べるミニブーケ", cta: "見る", icon: "flower" },
    { ...banner, id: "ad-2", sponsor: "月灯り珈琲", title: "静かに話せる、夜カフェの席", body: "2名さまのご予約を受付中", cta: "予約", icon: "coffee" },
    { ...banner, id: "ad-3", sponsor: "シネマ・ノワゼット", title: "ペアシートで観る週末の映画", body: "全国5館で上映中", cta: "見る", icon: "film" },
    { ...swipe, id: "ad-4", sponsor: "そよかぜトラベル", title: "日帰りで行く、海の見える町", body: "朝に出て、夕日を見て帰る。ふたりにちょうどいい距離の旅を集めました。", cta: "プランを見る", icon: "plane" },
    { ...swipe, id: "ad-5", sponsor: "アトリエ・ノノ", title: "初デートの服、一緒に選びます", body: "スタイリストがオンラインで30分相談にのります。", cta: "相談してみる", icon: "shirt" },
    { ...swipe, id: "ad-6", sponsor: "ビストロ・ミナモ", title: "記念日じゃなくても、いいディナー", body: "旬の野菜を使った全6品のコース。カウンター席もあります。", cta: "メニューを見る", icon: "utensils" },
    { ...sponsor, id: "ad-7", monthlyFee: 20000, sponsor: "ジュエリー澄", title: "ふたりの時間に、長く寄り添うものを", body: "Meetly スポンサー企業", cta: "ブランドを見る", icon: "gem" },
    { ...sponsor, id: "ad-8", monthlyFee: 15000, sponsor: "サロン・ド・ユイ", title: "会う前の日に、30分のヘアケア", body: "Meetly スポンサー企業", cta: "サロンを見る", icon: "sparkles" },
  ];
}

/** 過去分の広告実績（ダミー）。今日の分は実際の操作で増えていく。 */
export function createSeedStats(ads: Ad[], now: Date): AdDailyStat[] {
  const today = dateKey(now);
  const daily = { banner: [1600, 0.006], swipe: [330, 0.018], sponsor: [420, 0.011] } as const;
  const stats: AdDailyStat[] = [];
  for (let back = 75; back >= 1; back--) {
    const date = addDays(today, -back);
    const growth = 1 - back * 0.006;
    const weekend = [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) ? 1.25 : 1;
    for (const ad of ads) {
      const random = seededRandom(`${date}-${ad.id}`);
      const [base, rate] = daily[ad.placement];
      const impressions = Math.round(base * growth * weekend * (0.85 + random() * 0.3));
      const clicks = Math.round(impressions * rate * (0.7 + random() * 0.6));
      stats.push({ date, adId: ad.id, impressions, clicks, revenue: (impressions / 1000) * ad.cpm + clicks * ad.cpc });
    }
  }
  return stats;
}
