"use client";

import Link from "next/link";
import { SponsorAd } from "@/components/ads";
import { Photo } from "@/components/photo";
import { Loading, PageHeader, buttonClass } from "@/components/ui";
import { dateKey, formatDate, formatTime } from "@/lib/date";
import type { MatchSummary } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

export default function MatchesPage() {
  const { data: matches } = useQuery((repo) => repo.listMatches());
  if (!matches) return <Loading />;
  const fresh = matches.filter((m) => !m.lastMessage);
  const chats = matches.filter((m) => m.lastMessage);
  return (
    <>
      <PageHeader title="マッチング" />
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pt-1 pb-6">
        {fresh.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-bold">新しいマッチング</h2>
            <ul className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
              {fresh.map(({ match, partner }) => (
                <li key={match.id} className="shrink-0">
                  <Link href={`/chat/${match.id}`} className="block w-18 text-center text-xs">
                    <span className="brand-gradient block size-18 rounded-full p-0.5"><span className="block size-full overflow-hidden rounded-full border-2 border-white"><Photo src={partner.photos[0]} /></span></span>
                    <span className="mt-1.5 block truncate">{partner.nickname}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <SponsorAd slot={0} />
        <section>
          <h2 className="text-sm font-bold">チャット</h2>
          {chats.length > 0 ? <ul className="divide-y divide-line">{chats.map((c) => <ChatRow key={c.match.id} item={c} />)}</ul> : (
            <div className="py-6">
              <p className="text-sm leading-relaxed text-ink-soft">{fresh.length ? "新しくマッチングした人に、メッセージを送ってみましょう。" : "お互いにいいねすると、ここでチャットできます。"}</p>
              {!fresh.length && <Link href="/discover" className={buttonClass("primary", "mt-4 w-full")}>お相手をさがす</Link>}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function ChatRow({ item: { match, partner, lastMessage, unread } }: { item: MatchSummary }) {
  const at = lastMessage?.at ?? match.createdAt;
  const isToday = dateKey(new Date(at)) === dateKey(new Date());
  return (
    <li>
      <Link href={`/chat/${match.id}`} className="flex items-center gap-3 py-3">
        <span className="size-14 shrink-0 overflow-hidden rounded-full"><Photo src={partner.photos[0]} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2"><b className="truncate">{partner.nickname}</b><time className="shrink-0 text-xs text-ink-soft">{isToday ? formatTime(at) : formatDate(at)}</time></span>
          <span className="mt-0.5 flex items-center gap-2"><span className={`flex-1 truncate text-sm ${unread ? "font-bold" : "text-ink-soft"}`}>{lastMessage?.body}</span>{unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1.5 text-[11px] font-bold text-white"><span className="sr-only">未読</span>{unread}</span>}</span>
        </span>
      </Link>
    </li>
  );
}
