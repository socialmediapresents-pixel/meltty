import { FREE_PHOTOS_PER_DAY, FREE_TALKS_PER_DAY } from "./constants";
import { addMonths, dateKey } from "./date";
import type { Account, DailyUsage } from "./types";

/** 上限に達したときのメッセージに必ず付ける文。画面はこれを見てプランへのリンクを出す */
export const LIMIT_HINT = "続きは明日になってから、またはプレミアムプランでどうぞ。";

export interface PlanStatus {
  /** 無制限で使えるか。全員無料の期間と、登録から1か月の無料期間も含む */
  premium: boolean;
  /** 会員が目標の人数になるまでの、全員無料の期間中 */
  campaign: boolean;
  /** 登録から1か月の無料期間中で、まだ申し込んでいない */
  trial: boolean;
  /** 次の更新日。解約済みと無料期間中は、無料プランに戻る日。全員無料の間は決まっていないので null */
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

export function planStatus(me: Account, today: string, campaign: boolean): PlanStatus {
  const plan = me.premium;
  const paid = Boolean(!campaign && plan && (!plan.endsAt || today < plan.endsAt));
  const trialEnd = addMonths(dateKey(new Date(me.createdAt)), 1);
  const trial = !campaign && !paid && today < trialEnd;
  const premium = campaign || paid || trial;
  const used = usageOn(me, today);
  return {
    premium,
    campaign,
    trial,
    periodEnd: trial ? trialEnd : paid && plan ? (plan.endsAt ?? nextRenewal(plan.since, today)) : null,
    cancelled: paid && Boolean(plan?.endsAt),
    talksLeft: premium ? null : Math.max(0, FREE_TALKS_PER_DAY - used.talks),
    photosLeft: premium ? null : Math.max(0, FREE_PHOTOS_PER_DAY - used.photos),
  };
}
