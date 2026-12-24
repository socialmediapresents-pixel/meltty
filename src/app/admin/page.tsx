"use client";

import Link from "next/link";
import { PushInvite } from "@/components/push-settings";
import { RevenueChart } from "@/components/revenue-chart";
import { Loading } from "@/components/ui";
import { count, ctr, yen } from "@/lib/ads";
import { ADS_ENABLED, MEMBER_GOAL, MEMBER_LONG_TERM_GOAL, PREMIUM_ENABLED, PREMIUM_PRICE } from "@/lib/constants";
import { useQuery } from "@/lib/use-query";

const PANEL = "rounded-2xl bg-white p-5";

function Meter({ value, goal, label }: { value: number; goal: number; label: string }) {
  const ratio = Math.min(value / goal, 1);
  return <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.round(Math.min(value, goal))} className="mt-3 h-2 overflow-hidden rounded-full bg-[#e6dcfb]"><div className="h-full rounded-full bg-violet" style={{ width: `${ratio * 100}%` }} /></div>;
}

export default function AdminHome() {
  const { data } = useQuery((repo) => repo.getOverview());
  if (!data) return <Loading />;
  const { revenue } = data;
  const reaching = revenue.forecast >= revenue.goal;
  const tiles = [
    ["今月の新規会員", `${count(data.newThisMonth)}人`], ["続いているトーク", `${count(data.talks)}件`],
    ...(PREMIUM_ENABLED ? [["プレミアム会員", data.campaign ? "全員無料の期間中" : `${count(data.premiumMembers)}人`], ["月額の売上（手数料前）", `${yen(data.premiumMembers * PREMIUM_PRICE)} / 月`]] : []),
    ...(ADS_ENABLED ? [["今月の広告表示", `${count(revenue.impressions)}回`], ["今月のクリック", `${count(revenue.clicks)}回`]] : []),
  ];
  return (
    <>
      <h1 className="sr-only">概要</h1>
      <PushInvite href="/admin/notifications">この端末は、まだ通知を受け取れません。オンにすると、通報や確認待ちの写真が届いたときに分かります。</PushInvite>
      {data.openReports > 0 && <Link href="/admin/reports" className="flex min-h-12 items-center justify-between rounded-2xl bg-blush px-5 text-sm font-bold">未対応の通報が{data.openReports}件あります<span className="text-violet underline">確認する</span></Link>}
      {data.pendingPhotos > 0 && <Link href="/admin/photos" className="flex min-h-12 items-center justify-between rounded-2xl bg-blush px-5 text-sm font-bold">確認待ちの写真が{data.pendingPhotos}件あります<span className="text-violet underline">確認する</span></Link>}
      <div className="grid gap-4 md:grid-cols-2">
        {ADS_ENABLED && <section className={PANEL}>
          <h2 className="text-sm text-ink-soft">今月の広告収益</h2>
          <p className="mt-1 text-5xl font-bold tracking-tight" data-testid="month-revenue">{yen(revenue.total)}</p>
          <Meter value={revenue.total} goal={revenue.goal} label="月間広告収益の達成度" />
          <p className="mt-2 text-sm">目標 {yen(revenue.goal)} の{Math.floor((revenue.total / revenue.goal) * 100)}%</p>
          <p className="mt-1 text-sm text-ink-soft">月末の見込み {yen(revenue.forecast)}（{reaching ? "目標に届くペースです" : `目標まで${yen(revenue.goal - revenue.forecast)}不足`}）</p>
        </section>}
        <section className={PANEL}>
          <h2 className="text-sm text-ink-soft">会員数</h2>
          <p className="mt-1 text-3xl font-bold" data-testid="member-count">{count(data.members)}人</p>
          <Meter value={data.members} goal={MEMBER_GOAL} label="会員数の達成度" />
          <p className="mt-2 text-sm">初期目標 {count(MEMBER_GOAL)}人の{Math.floor((data.members / MEMBER_GOAL) * 100)}%</p>
          <p className="mt-1 text-sm text-ink-soft">利用中 {count(data.activeMembers)}人・将来の目標 {count(MEMBER_LONG_TERM_GOAL)}人</p>
        </section>
      </div>
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">{tiles.map(([label, value]) => <div key={label} className={PANEL}><dt className="text-xs text-ink-soft">{label}</dt><dd className="mt-1 text-xl font-bold">{value}</dd></div>)}</dl>
      {ADS_ENABLED && <>
      <section className={PANEL}><RevenueChart report={revenue} /></section>
      <section className={`${PANEL} overflow-x-auto`}>
        <h2 className="mb-3 text-sm font-bold">月ごとの収益</h2>
        <table className="w-full min-w-140 text-right text-sm tabular-nums">
          <thead className="text-xs text-ink-soft"><tr>{["月", "表示", "クリック", "クリック率", "表示・クリック収益", "スポンサー契約", "合計"].map((h, i) => <th key={h} className={`py-2 font-normal ${i === 0 ? "text-left" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{data.monthlyTotals.map((m) => <tr key={m.month} className="border-t border-line"><th className="py-2.5 text-left font-normal">{m.month.replace("-", "年")}月</th><td>{count(m.impressions)}</td><td>{count(m.clicks)}</td><td>{ctr(m.clicks, m.impressions)}</td><td>{yen(m.performance)}</td><td>{yen(m.sponsor)}</td><td className="font-bold">{yen(m.total)}</td></tr>)}</tbody>
        </table>
      </section>
      <p className="text-xs leading-relaxed text-ink-soft">過去の数値はダミーです。今日の分は、このブラウザでの操作に応じて増えます。</p>
      </>}
    </>
  );
}
