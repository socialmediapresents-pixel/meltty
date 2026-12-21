"use client";

import { BriefcaseBusiness, Info, MapPin } from "lucide-react";
import { useState } from "react";
import type { PublicProfile } from "@/lib/types";
import { Photo } from "./photo";

function PhotoPager({ profile }: { profile: PublicProfile }) {
  const [index, setIndex] = useState(0);
  const last = profile.photos.length - 1;
  return (
    <>
      <Photo src={profile.photos[index]} alt={`${profile.nickname}さんの写真 ${index + 1}枚目`} />
      {last > 0 && (
        <>
          <div aria-hidden className="absolute inset-x-4 top-3 flex gap-1.5">
            {profile.photos.map((p, i) => <span key={p} className={`h-1 flex-1 rounded-full ${i === index ? "bg-white" : "bg-ink/20"}`} />)}
          </div>
          <button type="button" aria-label="前の写真" onClick={() => setIndex((i) => Math.max(0, i - 1))} className="absolute top-0 bottom-0 left-0 w-1/2" />
          <button type="button" aria-label="次の写真" onClick={() => setIndex((i) => Math.min(last, i + 1))} className="absolute top-0 right-0 bottom-0 w-1/2" />
        </>
      )}
    </>
  );
}

export function ProfileCard({ profile, onDetail }: { profile: PublicProfile; onDetail: () => void }) {
  return (
    <div className="relative h-full">
      <PhotoPager profile={profile} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/85 via-ink/50 to-transparent p-5 pt-20 text-white">
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-baseline gap-2 text-2xl font-bold" data-testid="card-name">{profile.nickname}<span className="text-xl font-normal">{profile.age}歳</span></h2>
            <p className="mt-1 flex items-center gap-1 text-sm"><MapPin className="size-4" />{profile.prefecture}<span className="mx-1 opacity-60">/</span>{profile.job}</p>
          </div>
          <button type="button" onClick={onDetail} aria-label={`${profile.nickname}さんの詳細を見る`} className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full bg-white/20 backdrop-blur"><Info className="size-5" /></button>
        </div>
        <Tags items={profile.interests.slice(0, 3)} className="mt-3" tagClass="bg-white/20" />
      </div>
    </div>
  );
}

export function Tags({ items, className = "", tagClass = "bg-lilac text-ink" }: { items: string[]; className?: string; tagClass?: string }) {
  return <ul className={`flex flex-wrap gap-1.5 ${className}`}>{items.map((t) => <li key={t} className={`rounded-full px-3 py-1 text-xs ${tagClass}`}>{t}</li>)}</ul>;
}

export function ProfileDetail({ profile }: { profile: PublicProfile }) {
  return (
    <div className="space-y-4">
      <div className="relative aspect-4/5 overflow-hidden rounded-2xl"><PhotoPager profile={profile} /></div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
        <span className="flex items-center gap-1"><MapPin className="size-4" />{profile.prefecture}</span>
        {profile.job && <span className="flex items-center gap-1"><BriefcaseBusiness className="size-4" />{profile.job}</span>}
      </div>
      {profile.bio && <p className="text-[15px] leading-relaxed whitespace-pre-wrap">{profile.bio}</p>}
      <Tags items={profile.interests} />
    </div>
  );
}
