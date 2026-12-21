"use client";

import { Heart, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SwipeAdContent } from "@/components/ads";
import { FilterSheet } from "@/components/filter-sheet";
import { Photo } from "@/components/photo";
import { ProfileCard, ProfileDetail } from "@/components/profile-view";
import { SafetySheet } from "@/components/safety";
import { SwipeCard, type SwipeDirection } from "@/components/swipe-card";
import { Sheet } from "@/components/sheet";
import { Button, ErrorText, Loading, Wordmark, buttonClass } from "@/components/ui";
import { MAX_FILTER_AGE, areaLabel } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { Ad, PublicProfile } from "@/lib/types";
import { errorMessage, useQuery } from "@/lib/use-query";

type Card = { key: string; profile: PublicProfile } | { key: string; ad: Ad };

export default function DiscoverPage() {
  const { data: me } = useQuery((repo) => repo.getMe());
  const { data: deck, error: loadError } = useQuery((repo) => repo.getDeck());
  const [forced, setForced] = useState<{ key: string; direction: SwipeDirection } | null>(null);
  const [detail, setDetail] = useState<PublicProfile | null>(null);
  const [safety, setSafety] = useState<PublicProfile | null>(null);
  const [filtering, setFiltering] = useState(false);
  const [matched, setMatched] = useState<{ id: string; partner: PublicProfile } | null>(null);
  const [error, setError] = useState("");

  const cards: Card[] = [];
  if (deck?.ad) cards.push({ key: `ad-${deck.swipeCount}`, ad: deck.ad });
  for (const profile of deck?.profiles ?? []) cards.push({ key: profile.id, profile });
  if (deck?.upcomingAd && cards[0]) cards.splice(1, 0, { key: `ad-${deck.swipeCount + 1}`, ad: deck.upcomingAd });
  const [top, next] = cards;
  const topKey = top?.key;
  const modalOpen = Boolean(detail || safety || filtering || matched);

  const fly = useCallback((direction: SwipeDirection) => {
    if (topKey) setForced({ key: topKey, direction });
  }, [topKey]);

  useEffect(() => {
    if (modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") fly("left");
      if (e.key === "ArrowRight") fly("right");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fly, modalOpen]);

  const onSwiped = async (card: Card, direction: SwipeDirection) => {
    setError("");
    try {
      if ("ad" in card) return await getRepository().finishSwipeAd();
      const { match } = await getRepository().swipe(card.profile.id, direction === "right" ? "like" : "skip");
      if (match) setMatched({ id: match.id, partner: card.profile });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const filters = me?.filters;
  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between px-4">
        <Wordmark />
        <button type="button" onClick={() => setFiltering(true)} className="flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm">
          <SlidersHorizontal className="size-4 text-violet" />
          {filters ? `${areaLabel(filters.area)}・${filters.minAge}〜${filters.maxAge >= MAX_FILTER_AGE ? "" : filters.maxAge}歳` : "条件"}
        </button>
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-3">
        <ErrorText>{error || loadError?.message || ""}</ErrorText>
        {!deck ? <Loading /> : top ? (
          <>
            <div className="relative min-h-0 flex-1" role="group" aria-label="プロフィールカード">
              {[top, next].map((card) => card && (
                <SwipeCard
                  key={card.key}
                  active={card === top}
                  forced={forced?.key === card.key ? forced.direction : null}
                  labels={"ad" in card ? { left: "次へ", right: "次へ" } : { left: "スキップ", right: "いいね" }}
                  onSwiped={(direction) => onSwiped(card, direction)}
                >
                  {"ad" in card ? <SwipeAdContent ad={card.ad} visible={card === top} /> : <ProfileCard profile={card.profile} onDetail={() => setDetail(card.profile)} />}
                </SwipeCard>
              ))}
            </div>
            <div className="flex h-20 shrink-0 items-end justify-center gap-10">
              {"ad" in top ? <Button variant="secondary" className="w-full" onClick={() => fly("left")}>広告を閉じて次の人へ</Button> : (
                <>
                  <button type="button" aria-label="スキップ" onClick={() => fly("left")} className="grid size-16 place-items-center rounded-full border border-line bg-white text-ink-soft shadow-card transition active:scale-90"><X className="size-8" /></button>
                  <button type="button" aria-label="いいね" onClick={() => fly("right")} className="brand-gradient grid size-16 place-items-center rounded-full text-white shadow-card transition active:scale-90"><Heart className="size-8" fill="currentColor" /></button>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col justify-center gap-3">
            <h2 className="text-xl font-bold">条件に合う人は、これで全員です</h2>
            <p className="mb-3 text-sm leading-relaxed text-ink-soft">地域や年齢を広げるか、スキップした人をもう一度見てみましょう。</p>
            <Button onClick={() => setFiltering(true)}>条件を変える</Button>
            <Button variant="secondary" onClick={() => getRepository().resetSkips()}>スキップした人をもう一度見る</Button>
          </div>
        )}
      </div>

      {filtering && filters && <FilterSheet filters={filters} onClose={() => setFiltering(false)} />}
      {detail && !safety && (
        <Sheet title={`${detail.nickname}さん（${detail.age}歳）`} onClose={() => setDetail(null)}>
          <ProfileDetail profile={detail} />
          <Button variant="quiet" className="mt-3 w-full" onClick={() => setSafety(detail)}>通報・ブロック</Button>
        </Sheet>
      )}
      {safety && <SafetySheet profile={safety} onClose={() => setSafety(null)} onBlocked={() => { setSafety(null); setDetail(null); }} />}
      {matched && me && (
        <Sheet title="マッチングしました" onClose={() => setMatched(null)}>
          <div className="animate-[pop-in_0.3s_ease-out] text-center" data-testid="match-sheet">
            <div aria-hidden className="mx-auto flex justify-center">
              <div className="size-28 -rotate-6 overflow-hidden rounded-full shadow-card ring-4 ring-white"><Photo src={me.photos[0]} /></div>
              <div className="-ml-5 size-28 rotate-6 overflow-hidden rounded-full shadow-card ring-4 ring-white"><Photo src={matched.partner.photos[0]} /></div>
            </div>
            <p className="mt-5 leading-relaxed">{matched.partner.nickname}さんも、あなたにいいねしています。</p>
            <Link href={`/chat/${matched.id}`} className={buttonClass("primary", "mt-5 w-full")}>メッセージを送る</Link>
            <Button variant="quiet" className="mt-1 w-full" onClick={() => setMatched(null)}>もう少しさがす</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
