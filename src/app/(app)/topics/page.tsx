"use client";

import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TalkAdContent } from "@/components/ads";
import { LimitError, QuotaNote } from "@/components/plan";
import { Sheet } from "@/components/sheet";
import { TopicIcon } from "@/components/topic-icon";
import { Button, Wordmark } from "@/components/ui";
import { TOPICS, TOPIC_IDS, type TopicId } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { Ad } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";

export default function TopicsPage() {
  const router = useRouter();
  const [searching, setSearching] = useState<TopicId | null>(null);
  const [ready, setReady] = useState<{ talkId: string; ad: Ad } | null>(null);
  const [error, setError] = useState("");

  const start = async (topic: TopicId) => {
    setSearching(topic);
    setError("");
    try {
      const { talk, ad } = await getRepository().startTalk(topic);
      if (ad) setReady({ talkId: talk.id, ad });
      else router.push(`/chat/${talk.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
    setSearching(null);
  };
  const open = () => ready && router.push(`/chat/${ready.talkId}`);

  return (
    <>
      <header className="flex h-14 shrink-0 items-center px-4"><Wordmark /></header>
      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-5">
        <h1 className="text-2xl font-bold">今日は、何を話しますか？</h1>
        <p className="mt-1.5 mb-4 text-sm text-ink-soft">話題を選ぶと、話せる人と1対1でつながります。<br /><QuotaNote kind="talks" /></p>
        <LimitError>{error}</LimitError>
        <ul className="mt-4 grid grid-cols-2 gap-3">
          {TOPIC_IDS.map((id) => (
            <li key={id}><button type="button" disabled={searching !== null} onClick={() => start(id)} className="flex min-h-17 w-full items-center gap-3 rounded-2xl border border-line bg-white px-3.5 text-left text-[15px] font-bold transition active:scale-[0.98] active:bg-lilac"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-lilac text-violet"><TopicIcon topic={id} /></span><span className="break-keep">{TOPICS[id].label}</span></button></li>
          ))}
        </ul>
        <p className="mt-5 flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm leading-relaxed"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-violet" /><span>お話はアプリの中だけです。連絡先の交換と、出会い目的の利用は禁止しています。</span></p>
      </div>
      {searching && (
        <div role="status" className="fixed inset-0 z-20 grid place-items-center bg-white/90">
          <div className="text-center"><span className="brand-gradient mx-auto grid size-20 animate-pulse place-items-center rounded-full text-white"><TopicIcon topic={searching} className="size-9" /></span><p className="mt-5 font-bold">「{TOPICS[searching].label}」を話せる人を<br />さがしています…</p></div>
        </div>
      )}
      {ready && (
        <Sheet title="話せる人が見つかりました" onClose={open}>
          <TalkAdContent ad={ready.ad} />
          <Button className="mt-4 w-full" onClick={open}>トークへ進む</Button>
        </Sheet>
      )}
    </>
  );
}
