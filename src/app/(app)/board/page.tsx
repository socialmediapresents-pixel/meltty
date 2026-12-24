"use client";

import { MessagesSquare, Plus, Search, ShieldCheck, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DailyCard, OfficialBadge, TalkTimeCard } from "@/components/official";
import { LimitError, QuotaNote } from "@/components/plan";
import { PhotoButton } from "@/components/photo-button";
import { Sheet } from "@/components/sheet";
import { TopicIcon } from "@/components/topic-icon";
import { Button, Field, Loading } from "@/components/ui";
import { MAX_MESSAGE, MAX_THREAD_TITLE, TOPICS, TOPIC_IDS, type TopicId } from "@/lib/constants";
import { OFFICIAL } from "@/lib/daily";
import { getRepository } from "@/lib/data";
import { formatAgo } from "@/lib/date";
import { THREAD_SORTS, type ThreadSort, type ThreadSummary } from "@/lib/types";
import { errorMessage, useQuery } from "@/lib/use-query";
import { detailPath } from "@/lib/paths";

export default function BoardPage() {
  const [sort, setSort] = useState<ThreadSort>("popular");
  const [text, setText] = useState("");
  const [searching, setSearching] = useState(false);
  const [creating, setCreating] = useState(false);
  const { data: threads } = useQuery((repo) => repo.listThreads(sort, text), `${sort}:${text}`);
  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between px-2">
        <button type="button" aria-label="掲示板をさがす" aria-expanded={searching} onClick={() => { setSearching(!searching); setText(""); }} className="grid size-11 place-items-center"><Search className="size-5" /></button>
        <h1 className="text-lg font-bold">掲示板</h1>
        <button type="button" aria-label="スレッドを作る" onClick={() => setCreating(true)} className="brand-gradient grid size-11 place-items-center rounded-full text-white"><Plus className="size-6" /></button>
      </header>
      <div className="shrink-0 space-y-2 px-4 pt-1 pb-2">
        {searching && <input autoFocus type="search" className="field" aria-label="さがす言葉" placeholder="題名・本文・話題" value={text} onChange={(e) => setText(e.target.value)} />}
        <div role="group" aria-label="並び順" className="grid grid-cols-3 rounded-full bg-lilac p-1">
          {(Object.entries(THREAD_SORTS) as [ThreadSort, string][]).map(([key, label]) => <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)} className={`min-h-10 rounded-full text-sm ${sort === key ? "bg-white font-bold shadow-sm" : "text-ink-soft"}`}>{label}</button>)}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        {sort !== "favorite" && !text && <><DailyCard /><TalkTimeCard /></>}
        {!threads ? <Loading /> : threads.length === 0 ? <p className="py-6 text-sm text-ink-soft">{text ? "見つかりませんでした。" : sort === "favorite" ? "☆を押したスレッドが、ここに並びます。" : "まだスレッドはありません。"}</p> : (
          <ul className="divide-y divide-line">{threads.map((t) => <ThreadRow key={t.thread.id} item={t} />)}</ul>
        )}
        <p className="mt-4 flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm leading-relaxed"><ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-violet" /><span>お話はアプリの中だけです。連絡先の交換と、出会い目的の利用、ビジネスなどの勧誘は禁止です。違反したアカウントは永久に凍結します。</span></p>
      </div>
      {creating && <CreateThread onClose={() => setCreating(false)} />}
    </>
  );
}

function ThreadRow({ item: { thread, replies, lastAt, favorite } }: { item: ThreadSummary }) {
  return (
    <li className="flex items-center gap-1 py-3" data-testid="thread">
      <Link href={detailPath("board", thread.id)} className="flex min-w-0 flex-1 items-center gap-3">
        {thread.photo ? <span role="img" aria-label="スレッドの写真" className="h-17 w-22 shrink-0 rounded-xl bg-lilac bg-cover bg-center" style={{ backgroundImage: `url("${thread.photo}")` }} /> : <span className="flex h-17 w-22 shrink-0 flex-col items-center justify-center gap-1 rounded-xl bg-linear-to-br from-[#fbdbe9] to-[#ddd0fb] text-violet"><TopicIcon topic={thread.topic} className="size-6" /><span className="text-[11px] font-bold text-ink">{TOPICS[thread.topic].label}</span></span>}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] leading-snug font-bold">{thread.title}</span>
          <span className="mt-1.5 flex items-center gap-3 text-xs text-ink-soft">{thread.authorId === OFFICIAL.id && <OfficialBadge />}{thread.photo && <span className="truncate">{TOPICS[thread.topic].label}</span>}<span className="flex items-center gap-1"><MessagesSquare aria-hidden className="size-3.5" /><span className="sr-only">返信</span>{replies}</span><time className="shrink-0">{formatAgo(lastAt, new Date())}</time></span>
        </span>
      </Link>
      <button type="button" aria-label="お気に入り" aria-pressed={favorite} onClick={() => getRepository().toggleFavorite(thread.id)} className="grid size-11 shrink-0 place-items-center text-violet"><Star className="size-5" fill={favorite ? "currentColor" : "none"} /></button>
    </li>
  );
}

function CreateThread({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({ topic: "chat" as TopicId, title: "", body: "", photo: null as string | null });
  const [error, setError] = useState("");
  return (
    <Sheet title="スレッドを作る" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); getRepository().createThread(form).then((id) => router.push(detailPath("board", id)), (err) => setError(errorMessage(err))); }}>
        <Field label="話題"><select className="field" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value as TopicId })}>{TOPIC_IDS.map((id) => <option key={id} value={id}>{TOPICS[id].label}</option>)}</select></Field>
        <Field label="題名" hint={`${form.title.length} / ${MAX_THREAD_TITLE}文字`}><input className="field" required maxLength={MAX_THREAD_TITLE} value={form.title} placeholder="例：好きなおにぎりの具は？" onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="本文"><textarea className="field h-auto py-3 leading-relaxed" rows={4} required maxLength={MAX_MESSAGE} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
        <div>
          <p className="mb-1.5 text-sm font-bold">写真（任意）</p>
          {form.photo && <div role="img" aria-label="選んだ写真" className="mb-2 aspect-4/3 w-full rounded-2xl bg-cover bg-center" style={{ backgroundImage: `url("${form.photo}")` }} />}
          <PhotoButton kind="thread" onPhoto={(photo) => setForm((prev) => ({ ...prev, photo }))} onError={setError} />
          {form.photo && <button type="button" onClick={() => setForm({ ...form, photo: null })} className="min-h-11 px-4 text-sm text-ink-soft underline">写真を外す</button>}
          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">運営が確認するまで、写真はほかの人に見えません。人の顔や体、QRコード、連絡先が写った写真は使えません。<QuotaNote kind="photos" /></p>
        </div>
        <p className="text-xs leading-relaxed text-ink-soft">会員全員が読めます。恋人や会う相手の募集、連絡先、個人が分かることは書けません。</p>
        <LimitError>{error}</LimitError>
        <Button type="submit" className="w-full">作る</Button>
      </form>
    </Sheet>
  );
}
