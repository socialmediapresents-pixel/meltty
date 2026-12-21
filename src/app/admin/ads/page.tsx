"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { AdArt } from "@/components/ads";
import { AdForm } from "@/components/ad-form";
import { Button, Loading } from "@/components/ui";
import { count, ctr, yen } from "@/lib/ads";
import { getRepository } from "@/lib/data";
import { AD_PLACEMENTS, type Ad } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

export default function AdminAds() {
  const { data: rows } = useQuery((repo) => repo.listAds());
  const [editing, setEditing] = useState<Ad | "new" | null>(null);
  if (!rows) return <Loading />;
  return (
    <>
      <div className="flex items-center justify-between"><h1 className="text-xl font-bold">広告（今月の実績）</h1><Button onClick={() => setEditing("new")}><Plus className="size-4" />広告を追加</Button></div>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {rows.map(({ ad, impressions, clicks, revenue }) => (
          <li key={ad.id} className="rounded-2xl bg-white p-5" data-testid="ad-row">
            <div className="flex gap-4">
              <AdArt icon={ad.icon} className="size-14 rounded-xl" />
              <div className="min-w-0 flex-1"><p className="text-xs text-ink-soft">{AD_PLACEMENTS[ad.placement]}・{ad.status === "active" ? "配信中" : "停止中"}</p><h2 className="mt-0.5 truncate font-bold">{ad.sponsor}</h2><p className="truncate text-sm text-ink-soft">{ad.title}</p></div>
            </div>
            <dl className="mt-4 grid grid-cols-4 gap-2 text-sm">{[["表示", count(impressions)], ["クリック", count(clicks)], ["クリック率", ctr(clicks, impressions)], ["収益", yen(revenue)]].map(([k, v]) => <div key={k}><dt className="text-[11px] text-ink-soft">{k}</dt><dd className="font-bold">{v}</dd></div>)}</dl>
            <p className="mt-3 text-xs text-ink-soft">{ad.monthlyFee > 0 ? `月額 ${yen(ad.monthlyFee)}` : `1,000回表示 ${yen(ad.cpm)}・1クリック ${yen(ad.cpc)}`}（{ad.startDate}〜{ad.endDate}）</p>
            <div className="mt-4 flex gap-2"><Button variant="secondary" compact className="flex-1" onClick={() => setEditing(ad)}>編集</Button><Button variant="secondary" compact className="flex-1" onClick={() => getRepository().setAdStatus(ad.id, ad.status === "active" ? "paused" : "active")}>{ad.status === "active" ? "配信を止める" : "配信を再開"}</Button></div>
          </li>
        ))}
      </ul>
      {editing && <AdForm ad={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}
