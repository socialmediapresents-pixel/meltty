"use client";

import { ChevronRight, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { TalkTimeCard } from "@/components/official";
import { LimitError, QuotaNote } from "@/components/plan";
import { useStartTalk } from "@/components/start-talk";
import { TopicIcon } from "@/components/topic-icon";
import { Wordmark } from "@/components/ui";
import { TOPICS, TOPIC_IDS, type TopicId } from "@/lib/constants";
import { getRepository } from "@/lib/data";

export default function TopicsPage() {
  const [searching, setSearching] = useState<TopicId | null>(null);
  const { begin, error, adSheet } = useStartTalk();
  const start = async (topic: TopicId) => {
    setSearching(topic);
    await begin(() => getRepository().startTalk(topic));
    setSearching(null);
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center px-4"><Wordmark /></header>
      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-5">
        <h1 className="text-2xl font-bold">今日は、何を話しますか？</h1>
        <p className="mt-1.5 mb-4 text-sm text-ink-soft">話題を選ぶと、話せる人と1対1でつながります。<br /><QuotaNote kind="talks" /></p>
        <TalkTimeCard />
        <LimitError>{error}</LimitError>
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {TOPIC_IDS.map((id) => (
            <li key={id}><button type="button" disabled={searching !== null} onClick={() => start(id)} className="flex min-h-17 w-full items-center gap-3 rounded-2xl border border-line bg-white px-3.5 text-left text-[15px] font-bold transition active:scale-[0.98] active:bg-lilac"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lilac text-violet"><TopicIcon topic={id} /></span><span className="break-keep">{TOPICS[id].label}</span></button></li>
          ))}
        </ul>
        <Link href="/topics/search" className="mt-3 flex min-h-17 items-center gap-3 rounded-2xl border border-line px-3.5 active:bg-lilac"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lilac text-violet"><Search className="size-5" /></span><span className="flex-1"><span className="block text-[15px] font-bold">相手をさがす</span><span className="block text-xs text-ink-soft">都道府県と趣味から選べます</span></span><ChevronRight className="size-4 text-ink-soft" /></Link>
        <p className="mt-5 flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm leading-relaxed"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-violet" /><span>お話はアプリの中だけです。連絡先の交換と、出会い目的の利用、ビジネスなどの勧誘は禁止です。違反したアカウントは永久に凍結します。</span></p>
      </div>
      {searching && (
        <div role="status" className="fixed inset-0 z-20 grid place-items-center bg-white/90">
          <div className="text-center"><span className="brand-gradient mx-auto grid size-20 animate-pulse place-items-center rounded-full text-white"><TopicIcon topic={searching} className="size-9" /></span><p className="mt-5 font-bold">「{TOPICS[searching].label}」を話せる人を<br />さがしています…</p></div>
        </div>
      )}
      {adSheet}
    </>
  );
}
