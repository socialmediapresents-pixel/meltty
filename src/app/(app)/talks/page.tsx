"use client";

import Link from "next/link";
import { SponsorAd } from "@/components/ads";
import { Avatar } from "@/components/avatar";
import { Loading, PageHeader, buttonClass } from "@/components/ui";
import { TOPICS } from "@/lib/constants";
import { dateKey, formatDate, formatTime } from "@/lib/date";
import type { TalkSummary } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

export default function TalksPage() {
  const { data: talks } = useQuery((repo) => repo.listTalks());
  if (!talks) return <Loading />;
  return (
    <>
      <PageHeader title="トーク" />
      <div className="flex-1 space-y-4 overflow-y-auto px-4 pt-1 pb-6">
        <SponsorAd slot={0} />
        {talks.length > 0 ? <ul className="divide-y divide-line">{talks.map((t) => <TalkRow key={t.talk.id} item={t} />)}</ul> : (
          <div className="py-4">
            <p className="text-sm leading-relaxed text-ink-soft">いま続いているトークはありません。</p>
            <Link href="/topics" className={buttonClass("primary", "mt-4 w-full")}>話題を選ぶ</Link>
          </div>
        )}
      </div>
    </>
  );
}

function TalkRow({ item: { talk, partner, lastMessage, unread } }: { item: TalkSummary }) {
  const at = lastMessage?.at ?? talk.createdAt;
  const isToday = dateKey(new Date(at)) === dateKey(new Date());
  return (
    <li>
      <Link href={`/chat/${talk.id}`} className="flex items-center gap-3 py-3">
        <Avatar id={partner.avatar} photo={partner.photo} className="size-14" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2"><b className="truncate">{partner.nickname}</b><span className="shrink-0 text-xs text-ink-soft">{TOPICS[talk.topic].label}</span><time className="ml-auto shrink-0 text-xs text-ink-soft">{isToday ? formatTime(at) : formatDate(at)}</time></span>
          <span className="mt-0.5 flex items-center gap-2"><span className={`flex-1 truncate text-sm ${unread ? "font-bold" : "text-ink-soft"}`}>{lastMessage?.body}</span>{unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1.5 text-[11px] font-bold text-white"><span className="sr-only">未読</span>{unread}</span>}</span>
        </span>
      </Link>
    </li>
  );
}
