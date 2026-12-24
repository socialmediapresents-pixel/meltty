"use client";

import { ChevronLeft, Ellipsis, SendHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ProfileDetail } from "@/components/profile-view";
import { SafetySheet } from "@/components/safety";
import { Sheet } from "@/components/sheet";
import { ErrorText, Loading, buttonClass } from "@/components/ui";
import { MAX_MESSAGE, TOPICS } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { formatTime } from "@/lib/date";
import { useDetailId } from "@/lib/paths";
import { errorMessage, useQuery } from "@/lib/use-query";

export function ChatView() {
  const id = useDetailId();
  const router = useRouter();
  const { data: detail } = useQuery((repo) => repo.getTalk(id), id);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState<"profile" | "safety" | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const messageCount = detail?.messages.length;

  useEffect(() => {
    if (messageCount === undefined) return;
    bottom.current?.scrollIntoView({ block: "end" });
    void getRepository().markRead(id);
  }, [messageCount, id]);

  if (detail === undefined) return <Loading />;
  if (detail === null) {
    return <div className="flex flex-1 flex-col justify-center gap-4 p-6"><h1 className="text-xl font-bold">このトークは終了しました</h1><Link href="/talks" className={buttonClass()}>トーク一覧へ</Link></div>;
  }
  const { talk, partner, messages } = detail;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await getRepository().sendMessage(id, text);
      setText("");
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line px-2">
        <Link href="/talks" aria-label="戻る" className="grid size-11 place-items-center"><ChevronLeft /></Link>
        <button type="button" onClick={() => setSheet("profile")} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar id={partner.avatar} photo={partner.photo} className="size-9" />
          <h1 className="truncate font-bold">{partner.nickname}<span className="ml-2 text-sm font-normal text-ink-soft">{TOPICS[talk.topic].label}</span></h1>
        </button>
        <button type="button" onClick={() => setSheet("safety")} aria-label="終了・通報・ブロック" className="grid size-11 place-items-center"><Ellipsis /></button>
      </header>
      <div className="flex-1 overflow-y-auto bg-mist px-4 py-4">
        <p className="mb-5 text-center text-xs leading-relaxed text-ink-soft">連絡先の交換と、会う約束は禁止です。<br />「LINE」「連絡先」などの言葉は送れません。<br />誘われたら、返信せずに通報してください。</p>
        <ol className="space-y-3" aria-live="polite">
          {messages.map((m) => {
            const mine = m.senderId !== partner.id;
            return (
              <li key={m.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                <p className={`max-w-[76%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap ${mine ? "brand-gradient rounded-br-md text-white" : "rounded-bl-md bg-white"}`}>{m.body}</p>
                <time className="shrink-0 text-[10px] text-ink-soft">{formatTime(m.at)}</time>
              </li>
            );
          })}
        </ol>
        <div ref={bottom} className="h-1" />
      </div>
      <form onSubmit={send} className="shrink-0 border-t border-line bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {error && <div className="mb-2"><ErrorText>{error}</ErrorText></div>}
        <div className="flex items-end gap-2">
          <textarea aria-label="メッセージ" value={text} maxLength={MAX_MESSAGE} rows={1} placeholder="メッセージを入力" onChange={(e) => setText(e.target.value)} className="field field-sizing-content h-auto max-h-32 min-h-12 flex-1 resize-none rounded-3xl py-2.5" />
          <button type="submit" aria-label="送信" disabled={!text.trim()} className="brand-gradient grid size-12 shrink-0 place-items-center rounded-full text-white disabled:opacity-40"><SendHorizontal className="size-5" /></button>
        </div>
      </form>
      {sheet === "profile" && <Sheet title={`${partner.nickname}さん`} onClose={() => setSheet(null)}><ProfileDetail profile={partner} /></Sheet>}
      {sheet === "safety" && <SafetySheet profile={partner} talkId={id} onClose={() => setSheet(null)} onLeft={() => router.replace("/talks")} />}
    </>
  );
}
