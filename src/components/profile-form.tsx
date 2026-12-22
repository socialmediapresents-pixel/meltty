"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { getRepository } from "@/lib/data";
import { INTERESTS, MAX_BIO, MAX_INTERESTS, MAX_NICKNAME, MAX_PHOTOS, REGIONS } from "@/lib/constants";
import type { Account } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Photo, aiPhotoSources } from "./photo";
import { LOOK_COUNT } from "./portrait";
import { Button, ErrorText, Field } from "./ui";

function toggle(list: string[], item: string, max: number): string[] {
  if (list.includes(item)) return list.filter((x) => x !== item);
  return list.length < max ? [...list, item] : list;
}

export function ProfileForm({ me, submitLabel, onSaved }: { me: Account; submitLabel: string; onSaved: () => void }) {
  const [form, setForm] = useState({ nickname: me.nickname, prefecture: me.prefecture, job: me.job, bio: me.bio, interests: me.interests, photos: me.photos });
  const [error, setError] = useState("");
  const set = (patch: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...patch }));
  const samples = [...new Set([
    ...me.photos,
    ...aiPhotoSources(me.gender),
    ...Array.from({ length: LOOK_COUNT }, (_, i) => `demo:portrait:${me.gender}:look-${i}`),
    ...["sea", "mountain", "cafe", "city", "flower", "night"].map((s) => `demo:scene:${s}:1`),
  ])];

  return (
    <form
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await getRepository().saveProfile(form);
          onSaved();
        } catch (err) {
          setError(errorMessage(err));
        }
      }}
    >
      <fieldset>
        <legend className="text-sm font-bold">写真（最大{MAX_PHOTOS}枚）</legend>
        <p className="mt-1 mb-3 text-xs leading-relaxed text-ink-soft">試作品では実際の写真は使えません。AIの写真とイラストから選んでください。1枚目がメイン写真になります。</p>
        <div className="grid grid-cols-4 gap-2">
          {samples.map((src, i) => {
            const order = form.photos.indexOf(src);
            return (
              <button key={src} type="button" aria-pressed={order >= 0} aria-label={`サンプル写真${i + 1}${order === 0 ? "（メイン）" : ""}`} onClick={() => set({ photos: toggle(form.photos, src, MAX_PHOTOS) })} className={`relative aspect-3/4 overflow-hidden rounded-xl ${order >= 0 ? "ring-2 ring-violet ring-offset-2" : ""}`}>
                <Photo src={src} />
                {order >= 0 && <span className="brand-gradient absolute top-1 right-1 grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold text-white">{order === 0 ? "メイン" : order + 1}</span>}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Field label="ニックネーム" hint="本名は入力しないでください。"><input className="field" value={form.nickname} maxLength={MAX_NICKNAME} required onChange={(e) => set({ nickname: e.target.value })} /></Field>
      <Field label="お住まいの地域">
        <select className="field" value={form.prefecture} required onChange={(e) => set({ prefecture: e.target.value })}>
          <option value="">選択してください</option>
          {Object.entries(REGIONS).map(([region, list]) => <optgroup key={region} label={region}>{list.map((p) => <option key={p}>{p}</option>)}</optgroup>)}
        </select>
      </Field>
      <Field label="お仕事（任意）"><input className="field" value={form.job} maxLength={20} placeholder="例：デザイナー" onChange={(e) => set({ job: e.target.value })} /></Field>
      <Field label="自己紹介（任意）" hint={`${form.bio.length} / ${MAX_BIO}文字`}><textarea className="field h-auto py-3 leading-relaxed" rows={5} maxLength={MAX_BIO} value={form.bio} placeholder="休日の過ごし方や、好きなことを書いてみましょう" onChange={(e) => set({ bio: e.target.value })} /></Field>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">趣味（{form.interests.length} / {MAX_INTERESTS}）</legend>
        <div className="flex flex-wrap gap-2">
          {INTERESTS.map((item) => {
            const on = form.interests.includes(item);
            return <button key={item} type="button" aria-pressed={on} onClick={() => set({ interests: toggle(form.interests, item, MAX_INTERESTS) })} className={`flex min-h-10 items-center gap-1 rounded-full border px-4 text-sm ${on ? "border-violet bg-lilac font-bold" : "border-line"}`}>{on && <Check className="size-4 text-violet" />}{item}</button>;
          })}
        </div>
      </fieldset>
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full">{submitLabel}</Button>
    </form>
  );
}
