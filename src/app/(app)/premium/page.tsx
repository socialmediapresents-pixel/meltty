"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { Button, ErrorText, Loading, PageHeader } from "@/components/ui";
import { FREE_PHOTOS_PER_DAY, FREE_TALKS_PER_DAY, MEMBER_GOAL, PREMIUM_PRICE } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { addMonths, dateKey, formatDay } from "@/lib/date";
import { errorMessage, useQuery } from "@/lib/use-query";

const ROWS = [
  ["新しいトーク", `1日${FREE_TALKS_PER_DAY}人`, "無制限"],
  ["掲示板の写真", `1日${FREE_PHOTOS_PER_DAY}枚`, "無制限"],
  ["メッセージと返信", "無制限", "無制限"],
];

export default function PremiumPage() {
  const { data: plan } = useQuery((repo) => repo.getPlan());
  const [sheet, setSheet] = useState<"join" | "cancel" | null>(null);
  const [error, setError] = useState("");
  if (!plan) return <Loading />;
  const run = async (task: () => Promise<void>) => {
    try {
      await task();
      setError("");
      setSheet(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const today = dateKey(new Date());
  const terms = [
    ["内容", "プレミアムプラン（1か月ごと）"],
    ["料金", `月額${PREMIUM_PRICE}円（税込）`],
    ["支払いの時期", `今日と、毎月の更新日（次回は${formatDay(addMonths(today, 1))}）`],
    ["更新", "解約するまで、1か月ごとに自動で続きます"],
    ["使える時期", "申し込みのあと、すぐに使えます"],
    ["解約", "この画面からいつでもできます。更新日の前日までに解約すれば、次の料金はかかりません。途中で解約しても更新日の前日まで使え、日割りの返金はありません"],
    ["凍結時", "規約違反でアカウントが凍結された場合、支払い済みの料金は返金できません"],
  ];
  return (
    <>
      <PageHeader title="プレミアムプラン" back="/me" />
      <div className="flex-1 overflow-y-auto px-5 pt-1 pb-8">
        <p className="rounded-2xl bg-blush px-4 py-3 text-sm leading-relaxed">試作品です。申し込んでも<b>お金はかかりません</b>。カード番号の入力もありません。</p>
        {plan.premium ? (
          <section className="mt-6" data-testid="plan-status">
            <h2 className="text-xl font-bold">{plan.campaign ? "いまは全員、プレミアム無料です" : plan.trial ? "プレミアムを無料で体験中です" : "プレミアムを利用中です"}</h2>
            <p className="mt-2 leading-relaxed">{plan.campaign ? `会員が${MEMBER_GOAL.toLocaleString("ja-JP")}人になるまで、申し込みなしで無制限に使えます。終わる前にお知らせします。自動で料金がかかることはありません。` : plan.trial ? `登録から1か月は、全員無料です。${formatDay(plan.periodEnd!)}になると、自動で無料プランに戻ります。申し込まないかぎり、料金はかかりません。` : plan.cancelled ? `解約済みです。${formatDay(plan.periodEnd!)}になると、無料プランに戻ります。` : `次の更新日は${formatDay(plan.periodEnd!)}、料金は${PREMIUM_PRICE}円（税込）です。`}</p>
          </section>
        ) : (
          <section className="mt-6">
            <p className="text-sm text-ink-soft">トークも写真も、回数を気にせずに。</p>
            <p className="mt-1 font-bold"><span className="text-sm">月額 </span><span className="text-5xl tracking-tight">{PREMIUM_PRICE}</span><span className="text-sm"> 円（税込）</span></p>
          </section>
        )}
        <table className="mt-6 w-full text-sm">
          <thead><tr className="text-left"><th className="pb-2"><span className="sr-only">内容</span></th><th className="pb-2 font-normal text-ink-soft">無料</th><th className="pb-2 text-violet">プレミアム</th></tr></thead>
          <tbody>{ROWS.map(([label, free, premium]) => <tr key={label} className="border-t border-line"><th className="py-3.5 pr-2 text-left font-normal">{label}</th><td className="py-3.5 pr-2 text-ink-soft">{free}</td><td className="py-3.5 font-bold"><Check aria-hidden className="mr-1 inline size-4 text-violet" />{premium}</td></tr>)}</tbody>
        </table>
        <p className="mt-3 text-xs leading-relaxed text-ink-soft">プレミアムでも、連絡先を送ることはできません。広告は表示されます。</p>
        <div className="mt-6">
          {!plan.premium ? <Button className="w-full" onClick={() => setSheet("join")}>申し込み内容を確認する</Button>
            : plan.campaign || plan.trial ? null
            : plan.cancelled ? <Button className="w-full" onClick={() => run(() => getRepository().startPremium())}>解約を取り消す</Button>
            : <Button variant="secondary" className="w-full" onClick={() => setSheet("cancel")}>解約する</Button>}
        </div>
        {!sheet && <div className="mt-3"><ErrorText>{error}</ErrorText></div>}
      </div>
      {sheet === "join" && (
        <Sheet title="申し込み内容の確認" onClose={() => setSheet(null)}>
          <dl className="divide-y divide-line border-y border-line">{terms.map(([k, v]) => <div key={k} className="flex gap-3 py-2.5 text-sm leading-relaxed"><dt className="w-24 shrink-0 text-ink-soft">{k}</dt><dd className="flex-1">{v}</dd></div>)}</dl>
          <div className="mt-4 space-y-3">
            <ErrorText>{error}</ErrorText>
            <Button className="w-full" onClick={() => run(() => getRepository().startPremium())}>月額{PREMIUM_PRICE}円で申し込む（お試し）</Button>
            <Button variant="secondary" className="w-full" onClick={() => setSheet(null)}>やめる</Button>
          </div>
        </Sheet>
      )}
      {sheet === "cancel" && (
        <Sheet title="解約しますか？" onClose={() => setSheet(null)}>
          <p className="text-sm leading-relaxed">{formatDay(plan.periodEnd!)}の前日までは、このまま無制限で使えます。次の料金はかかりません。</p>
          <div className="mt-4 space-y-3">
            <ErrorText>{error}</ErrorText>
            <Button className="w-full" onClick={() => run(() => getRepository().cancelPremium())}>解約する</Button>
            <Button variant="secondary" className="w-full" onClick={() => setSheet(null)}>続ける</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
