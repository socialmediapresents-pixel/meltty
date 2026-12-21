"use client";

import { useState } from "react";
import { count, yen, type RevenueReport } from "@/lib/ads";
import { monthDays } from "@/lib/date";

/** 切りのよい目盛りの上限 */
function niceMax(value: number): number {
  const base = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  return ([1, 2, 4, 5, 10].find((m) => m * base >= value) ?? 10) * base;
}

export function RevenueChart({ report }: { report: RevenueReport }) {
  const [selected, setSelected] = useState<number | null>(null);
  const all = monthDays(report.month);
  const max = niceMax(Math.max(...report.days.map((d) => d.total)));
  const day = selected === null ? undefined : report.days[selected];
  return (
    <figure>
      <figcaption className="flex min-h-12 flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span className="font-bold">日ごとの広告収益</span>
        <span className="text-ink-soft" aria-live="polite">
          {day ? <>{Number(day.date.slice(5, 7))}/{Number(day.date.slice(8))}　<b className="text-ink">{yen(day.total)}</b>（表示 {count(day.impressions)}・クリック {count(day.clicks)}）</> : "棒を選ぶと内訳が見られます"}
        </span>
      </figcaption>
      <div className="mt-2 flex gap-2">
        <div aria-hidden className="flex h-44 flex-col justify-between text-right text-[11px] leading-none tabular-nums text-ink-soft"><span>{yen(max)}</span><span>{yen(max / 2)}</span><span>¥0</span></div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-44 items-stretch" onMouseLeave={() => setSelected(null)}>
            {["0%", "50%", "100%"].map((top) => <span key={top} aria-hidden className="absolute inset-x-0 h-px bg-line" style={{ top }} />)}
            {all.map((date, i) => {
              const d = report.days[i];
              if (!d) return <span key={date} className="flex-1" />;
              return (
                <button key={date} type="button" aria-label={`${date} ${yen(d.total)}`} onMouseEnter={() => setSelected(i)} onFocus={() => setSelected(i)} onClick={() => setSelected(i)} className="relative flex flex-1 items-end justify-center px-px">
                  <span className={`w-full max-w-6 rounded-t transition-colors ${selected === i ? "bg-[#4c1d95]" : "bg-violet"}`} style={{ height: `${(d.total / max) * 100}%` }} />
                </button>
              );
            })}
          </div>
          <div aria-hidden className="mt-1.5 flex text-[11px] text-ink-soft">{all.map((date, i) => <span key={date} className="flex-1 text-center whitespace-nowrap">{i === 0 || (i + 1) % 10 === 0 ? `${i + 1}` : ""}</span>)}</div>
        </div>
      </div>
    </figure>
  );
}
