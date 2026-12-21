"use client";

import { useState } from "react";
import { getRepository } from "@/lib/data";
import { addDays, dateKey } from "@/lib/date";
import { AD_ICONS, AD_PLACEMENTS, type Ad, type AdInput, type AdPlacement } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { AdArt } from "./ads";
import { Sheet } from "./sheet";
import { Button, ErrorText, Field } from "./ui";

function blank(): AdInput {
  const today = dateKey(new Date());
  return { placement: "sponsor", sponsor: "", title: "", body: "", cta: "くわしく見る", icon: "sparkles", cpm: 0, cpc: 0, monthlyFee: 20000, startDate: today, endDate: addDays(today, 30) };
}

export function AdForm({ ad, onClose }: { ad: Ad | undefined; onClose: () => void }) {
  const [form, setForm] = useState<AdInput>(() => {
    if (!ad) return blank();
    const { placement, sponsor, title, body, cta, icon, cpm, cpc, monthlyFee, startDate, endDate } = ad;
    return { placement, sponsor, title, body, cta, icon, cpm, cpc, monthlyFee, startDate, endDate };
  });
  const [error, setError] = useState("");
  const set = (patch: Partial<AdInput>) => setForm((prev) => ({ ...prev, ...patch }));
  const text = (key: "sponsor" | "title" | "body" | "cta", max: number) => ({ className: "field", value: form[key], maxLength: max, onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value }) });
  const money = (key: "cpm" | "cpc" | "monthlyFee") => ({ className: "field", type: "number", inputMode: "numeric" as const, min: 0, step: 1, value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set({ [key]: Number(e.target.value) }) });
  return (
    <Sheet title={ad ? "広告を編集" : "広告を追加"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); getRepository().saveAd(form, ad?.id).then(onClose, (err) => setError(errorMessage(err))); }}>
        <Field label="掲載場所"><select className="field" value={form.placement} onChange={(e) => set({ placement: e.target.value as AdPlacement })}>{Object.entries(AD_PLACEMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="企業名"><input {...text("sponsor", 30)} required /></Field>
        <Field label="見出し"><input {...text("title", 40)} required /></Field>
        <Field label="説明文"><input {...text("body", 100)} /></Field>
        <Field label="ボタンの文言"><input {...text("cta", 12)} required /></Field>
        <fieldset><legend className="mb-1.5 text-sm font-bold">絵柄</legend><div className="flex flex-wrap gap-2">{AD_ICONS.map((icon) => <button key={icon} type="button" aria-label={icon} aria-pressed={form.icon === icon} onClick={() => set({ icon })} className={`rounded-xl ${form.icon === icon ? "ring-2 ring-violet ring-offset-2" : ""}`}><AdArt icon={icon} className="size-11 rounded-xl" /></button>)}</div></fieldset>
        <div className="grid grid-cols-2 gap-3"><Field label="1,000回表示（円）"><input {...money("cpm")} /></Field><Field label="1クリック（円）"><input {...money("cpc")} /></Field></div>
        <Field label="月額契約料（円）" hint="契約期間の日数で日割りします。配信を止めても契約期間中は計上されます。変更すると過去の日割り分も変わるため、契約条件が変わったら新しい広告として追加してください。"><input {...money("monthlyFee")} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="開始日"><input className="field px-2" type="date" required value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field><Field label="終了日"><input className="field px-2" type="date" required value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} /></Field></div>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full">保存する</Button>
      </form>
    </Sheet>
  );
}
