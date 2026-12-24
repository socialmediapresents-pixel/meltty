"use client";

import { Clock } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { TALK_TIME, talkTime } from "@/lib/daily";
import { useQuery } from "@/lib/use-query";
import { detailPath } from "@/lib/paths";

export function OfficialBadge() {
  return <span className="shrink-0 rounded bg-violet px-1.5 py-0.5 text-[11px] leading-none font-bold text-white">公式</span>;
}

/** 掲示板の先頭に出す、運営からの今日のお題 */
export function DailyCard() {
  const { data: daily } = useQuery((repo) => repo.getDailyThread());
  if (!daily) return null;
  return (
    <Link href={detailPath("board", daily.thread.id)} data-testid="daily" className="mb-1 block rounded-2xl bg-lilac p-4 active:opacity-80">
      <span className="flex items-center gap-2 text-xs font-bold text-violet"><OfficialBadge />今日のお題</span>
      <span className="mt-2 block text-lg leading-snug font-bold">{daily.thread.title}</span>
      <span className="mt-1.5 block text-sm text-ink-soft">{daily.replies ? `返信${daily.replies}件` : "最初のひとことを書いてみましょう"}</span>
    </Link>
  );
}

const { start, end } = TALK_TIME;
const MESSAGES = {
  before: [`今夜${start}時からトークタイム`, `毎日${start}〜${end}時は、みんなが掲示板に集まる時間です。`],
  now: ["いまはトークタイムです", `${end}時まで。お題やスレッドに、ひとこと書いてみましょう。`],
  after: [`次のトークタイムは、明日${start}時から`, `毎日${start}〜${end}時は、みんなが掲示板に集まる時間です。`],
};

export function TalkTimeCard() {
  const [state, setState] = useState(() => talkTime(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setState(talkTime(new Date())), 20_000);
    return () => clearInterval(timer);
  }, []);
  const [title, body] = MESSAGES[state];
  return (
    <section data-testid="talk-time" className={`mt-3 mb-1 flex items-center gap-3 rounded-2xl p-3.5 ${state === "now" ? "brand-gradient text-white" : "bg-lilac"}`}>
      <Clock aria-hidden className={`size-6 shrink-0 ${state === "now" ? "" : "text-violet"}`} />
      <div><h2 className="flex items-center gap-2 text-[15px] font-bold">{title}{state !== "now" && <OfficialBadge />}</h2><p className="mt-0.5 text-xs">{body}</p></div>
    </section>
  );
}
