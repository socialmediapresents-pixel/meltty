"use client";

import { Coffee, Film, Flower2, Gem, Plane, Shirt, Sparkles, Utensils, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getRepository } from "@/lib/data";
import type { Ad, AdIcon } from "@/lib/types";
import { useQuery } from "@/lib/use-query";
import { buttonClass } from "./ui";

const ICONS: Record<AdIcon, LucideIcon> = { flower: Flower2, coffee: Coffee, film: Film, plane: Plane, shirt: Shirt, utensils: Utensils, gem: Gem, sparkles: Sparkles };

export function AdLabel({ children = "広告" }: { children?: string }) {
  return <span className="shrink-0 rounded border border-ink-soft/40 px-1 text-[10px] leading-4 text-ink-soft">{children}</span>;
}

export function AdArt({ icon, className = "", iconClass = "size-6" }: { icon: AdIcon; className?: string; iconClass?: string }) {
  const Icon = ICONS[icon];
  return <span aria-hidden className={`grid shrink-0 place-items-center bg-linear-to-br from-[#fbdbe9] to-[#ddd0fb] text-violet ${className}`}><Icon className={iconClass} strokeWidth={1.4} /></span>;
}

const VIEW_MS = 1000;

/** 半分以上が1秒以上見えたら「表示1回」と数える */
function useImpression(adId: string | undefined, enabled = true) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !adId || !enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (!entry?.isIntersecting) return;
      timer = setTimeout(() => {
        observer.disconnect();
        void getRepository().recordAdEvent(adId, "impression");
      }, VIEW_MS);
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [adId, enabled]);
  return ref;
}

const recordClick = (ad: Ad) => void getRepository().recordAdEvent(ad.id, "click");

const ROTATE_MS = 30_000;

/** 画面下部のバナー。30秒ごとに次の広告へ替わる */
export function BannerAd() {
  const { data: ads = [] } = useQuery((repo) => repo.listRunningAds("banner"));
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurn((t) => t + 1), ROTATE_MS);
    return () => clearInterval(timer);
  }, []);
  const ad = ads[turn % Math.max(ads.length, 1)];
  const ref = useImpression(ad?.id);
  if (!ad) return null;
  return (
    <div ref={ref} data-testid="banner-ad" className="shrink-0 border-t border-line bg-white">
      <Link href={`/ad/${ad.id}`} onClick={() => recordClick(ad)} className="flex h-15 items-center gap-3 px-3">
        <AdArt icon={ad.icon} className="size-11 rounded-lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold">{ad.title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-soft"><AdLabel /><span className="truncate">{ad.sponsor}</span></span>
        </span>
        <span className="rounded-full border border-violet/40 px-3 py-1.5 text-xs font-bold text-violet">{ad.cta}</span>
      </Link>
    </div>
  );
}

/** 企業スポンサー枠 */
export function SponsorAd({ slot }: { slot: number }) {
  const { data: ads = [] } = useQuery((repo) => repo.listRunningAds("sponsor"));
  const ad = ads[slot % Math.max(ads.length, 1)];
  const ref = useImpression(ad?.id);
  if (!ad) return null;
  return (
    <div ref={ref} data-testid="sponsor-ad">
      <Link href={`/ad/${ad.id}`} onClick={() => recordClick(ad)} className="flex items-center gap-4 rounded-2xl bg-mist p-3">
        <AdArt icon={ad.icon} className="size-18 rounded-xl" iconClass="size-8" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[11px] text-ink-soft"><AdLabel>PR</AdLabel><span className="truncate">{ad.sponsor}</span></span>
          <span className="mt-1 block text-sm leading-snug font-bold">{ad.title}</span>
          <span className="mt-1 block text-xs font-bold text-violet">{ad.cta}</span>
        </span>
      </Link>
    </div>
  );
}

/** プロフィール10人ごとに挟まるカード型広告 */
export function SwipeAdContent({ ad, visible }: { ad: Ad; visible: boolean }) {
  const ref = useImpression(ad.id, visible);
  return (
    <div ref={ref} data-testid="swipe-ad" className="flex h-full flex-col bg-white">
      <AdArt icon={ad.icon} className="min-h-0 w-full flex-1" iconClass="size-28" />
      <div className="p-5">
        <p className="flex items-center gap-2 text-xs text-ink-soft"><AdLabel />{ad.sponsor}</p>
        <h2 className="mt-2 text-xl leading-snug font-bold">{ad.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{ad.body}</p>
        <Link href={`/ad/${ad.id}`} onClick={() => recordClick(ad)} onPointerDown={(e) => e.stopPropagation()} tabIndex={visible ? 0 : -1} className={buttonClass("secondary", "mt-4 w-full")}>{ad.cta}</Link>
      </div>
    </div>
  );
}
