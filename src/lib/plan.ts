import { FREE_PHOTOS_PER_DAY, FREE_TALKS_PER_DAY } from "./constants";
import { addMonths } from "./date";
import type { Account, DailyUsage } from "./types";

/** 上限に達したときのメッセージに必ず付ける文。画面はこれを見てプランへのリンクを出す */
export const LIMIT_HINT = "続きは明日になってから、またはプレミアムプランでどうぞ。";

export interface PlanStatus {
  premium: boolean;
  /** 次の更新日。解約済みなら使える期間が終わる日 */
  periodEnd: string | null;
  cancelled: boolean;
  /** 今日の残り。プレミアムは無制限なので null */
  talksLeft: number | null;
  photosLeft: number | null;
}

/** 契約日から1か月ごとに区切り、today の次に来る区切りの日を返す */
export function nextRenewal(since: string, today: string): string {
  let months = 1;
  while (addMonths(since, months) <= today) months++;
  return addMonths(since, months);
}

export function usageOn(me: Account, today: string): DailyUsage {
  return me.usage?.date === today ? me.usage : { date: today, talks: 0, photos: 0 };
}

export function planStatus(me: Account, today: string): PlanStatus {
  const plan = me.premium;
  const premium = Boolean(plan && (!plan.endsAt || today < plan.endsAt));
  const used = usageOn(me, today);
  return {
    premium,
    periodEnd: premium && plan ? (plan.endsAt ?? nextRenewal(plan.since, today)) : null,
    cancelled: premium && Boolean(plan?.endsAt),
    talksLeft: premium ? null : Math.max(0, FREE_TALKS_PER_DAY - used.talks),
    photosLeft: premium ? null : Math.max(0, FREE_PHOTOS_PER_DAY - used.photos),
  };
}
