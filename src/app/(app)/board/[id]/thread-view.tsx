"use client";

import { ChevronLeft, Ellipsis, SendHorizontal, Star, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { MemberSheet } from "@/components/member-sheet";
import { OfficialBadge } from "@/components/official";
import { LimitError, QuotaNote } from "@/components/plan";
import { PhotoButton } from "@/components/photo-button";
import { SafetySheet } from "@/components/safety";
import { Sheet } from "@/components/sheet";
import { Button, Loading, buttonClass } from "@/components/ui";
import { MAX_MESSAGE, TOPICS } from "@/lib/constants";
import { OFFICIAL } from "@/lib/daily";
import { getRepository } from "@/lib/data";
import { formatAgo } from "@/lib/date";
import { useDetailId } from "@/lib/paths";
import type { PostRef, PublicProfile } from "@/lib/types";
import { errorMessage, useQuery } from "@/lib/use-query";

interface Entry {
  ref: PostRef;
  author: PublicProfile;
  body: string;
  /** 返信に添えた写真。スレッドの写真は題名の下に出す */
  photo: string | null;
  photoApproved: boolean;
  at: string;
  mine: boolean;
}

const canOpen = (entry: Entry) => !entry.mine && entry.author.id !== OFFICIAL.id;

export function ThreadView() {
  const id = useDetailId();
  const router = useRouter();
  const { data: detail } = useQuery((repo) => repo.getThread(id), id);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Entry | null>(null);
  const [profile, setProfile] = useState<PublicProfile | null>(null);

  if (detail === undefined) return <Loading />;
  if (detail === null) {
    return <div className="flex flex-1 flex-col justify-center gap-4 p-6"><h1 className="text-xl font-bold">このスレッドは見られません</h1><Link href="/board" className={buttonClass()}>掲示板へ</Link></div>;
  }
  const { thread, posts, favorite } = detail;
  const entries: Entry[] = [
    { ref: { threadId: id, postId: null }, author: detail.author, body: thread.body, photo: null, photoApproved: false, at: thread.createdAt, mine: detail.mine },
    ...posts.map(({ post, author, mine }) => ({ ref: { threadId: id, postId: post.id }, author, body: post.body, photo: post.photo, photoApproved: post.photoApproved, at: post.at, mine })),
  ];

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await getRepository().addPost(id, text, photo);
      setText("");
      setPhoto(null);
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  const remove = async (entry: Entry) => {
    try {
      await getRepository().deletePost(entry.ref);
      if (!entry.ref.postId) router.replace("/board");
    } catch (err) {
      setError(errorMessage(err));
    }
    setSelected(null);
  };

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line px-2">
        <Link href="/board" aria-label="戻る" className="grid size-11 place-items-center"><ChevronLeft /></Link>
        <p className="flex-1 truncate font-bold">{TOPICS[thread.topic].label}</p>
        <button type="button" aria-label="お気に入り" aria-pressed={favorite} onClick={() => getRepository().toggleFavorite(id)} className="grid size-11 place-items-center text-violet"><Star className="size-5" fill={favorite ? "currentColor" : "none"} /></button>
      </header>
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-6">
        <h1 className="text-xl leading-snug font-bold">{thread.title}</h1>
        {thread.photo && (
          <figure className="mt-3">
            <div role="img" aria-label="スレッドの写真" className="aspect-4/3 w-full rounded-2xl bg-lilac bg-cover bg-center" style={{ backgroundImage: `url("${thread.photo}")` }} />
            {!thread.photoApproved && <figcaption className="mt-1.5 text-xs text-ink-soft">写真は確認中です。いまはあなたにだけ見えています。</figcaption>}
          </figure>
        )}
        {entries.some(canOpen) && <p className="mt-3 text-xs text-ink-soft">アイコンを押すと、その人にトークを申し込めます。</p>}
        <ol className="mt-1 divide-y divide-line" aria-live="polite">
          {entries.map((entry, i) => (
            <li key={entry.ref.postId ?? "first"} className="flex gap-3 py-3.5" data-testid="post">
              {canOpen(entry) ? <button type="button" aria-label={`${entry.author.nickname}さんのプロフィール`} onClick={() => setProfile(entry.author)} className="-m-1 self-start p-1"><Avatar id={entry.author.avatar} photo={entry.author.photo} className="size-10" /></button> : <Avatar id={entry.author.avatar} photo={entry.author.photo} className="size-10" />}
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-2 text-xs text-ink-soft"><b className="truncate text-sm text-ink">{entry.author.nickname}</b>{entry.author.id === OFFICIAL.id ? <OfficialBadge /> : i === 0 && <span className="shrink-0 rounded bg-lilac px-1.5">作った人</span>}<time className="shrink-0">{formatAgo(entry.at, new Date())}</time></p>
                <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap">{entry.body}</p>
                {entry.photo && (
                  <figure className="mt-2">
                    <div role="img" aria-label="返信の写真" className="aspect-4/3 w-full max-w-64 rounded-xl bg-lilac bg-cover bg-center" style={{ backgroundImage: `url("${entry.photo}")` }} />
                    {!entry.photoApproved && <figcaption className="mt-1 text-xs text-ink-soft">写真は確認中です。いまはあなたにだけ見えています。</figcaption>}
                  </figure>
                )}
              </div>
              {entry.author.id !== OFFICIAL.id && <button type="button" aria-label={entry.mine ? "この投稿を消す" : "この投稿を通報・ブロック"} onClick={() => setSelected(entry)} className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center text-ink-soft"><Ellipsis className="size-5" /></button>}
            </li>
          ))}
        </ol>
        {posts.length === 0 && <p className="py-4 text-sm text-ink-soft">最初の返信を書いてみましょう。</p>}
      </div>
      <form onSubmit={send} className="shrink-0 border-t border-line bg-white p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {error && <div className="mb-2"><LimitError>{error}</LimitError></div>}
        {photo && (
          <div className="mb-2 flex items-center gap-3">
            <div className="relative">
              <div role="img" aria-label="選んだ写真" className="h-18 w-24 rounded-xl bg-cover bg-center" style={{ backgroundImage: `url("${photo}")` }} />
              <button type="button" aria-label="写真を外す" onClick={() => setPhoto(null)} className="absolute -top-3 -right-4 grid size-11 place-items-center"><span className="grid size-6 place-items-center rounded-full bg-ink text-white"><X className="size-4" /></span></button>
            </div>
            <p className="flex-1 pl-2 text-xs leading-relaxed text-ink-soft">運営の確認後に表示されます。人の顔や体、QRコード、連絡先が写った写真は使えません。<QuotaNote kind="photos" /></p>
          </div>
        )}
        <div className="flex items-end gap-1">
          <PhotoButton kind="post" iconOnly onPhoto={setPhoto} onError={setError} />
          <textarea aria-label="返信" value={text} maxLength={MAX_MESSAGE} rows={1} placeholder="みんなに返信" onChange={(e) => setText(e.target.value)} className="field field-sizing-content h-auto max-h-32 min-h-12 min-w-0 flex-1 resize-none rounded-3xl py-2.5" />
          <button type="submit" aria-label="送信" disabled={!text.trim() && !photo} className="brand-gradient ml-1 grid size-12 shrink-0 place-items-center rounded-full text-white disabled:opacity-40"><SendHorizontal className="size-5" /></button>
        </div>
      </form>
      {profile && <MemberSheet profile={profile} topic={thread.topic} onClose={() => setProfile(null)} />}
      {selected && !selected.mine && <SafetySheet profile={selected.author} post={selected.ref} onClose={() => setSelected(null)} onLeft={() => setSelected(null)} />}
      {selected?.mine && (
        <Sheet title={selected.ref.postId ? "この返信を消しますか？" : "スレッドを消しますか？"} onClose={() => setSelected(null)}>
          <p className="mb-4 text-sm leading-relaxed">{selected.ref.postId ? "元に戻すことはできません。" : "ほかの人の返信も、すべて一緒に消えます。元に戻すことはできません。"}</p>
          <Button variant="danger" className="w-full" onClick={() => remove(selected)}>消す</Button>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setSelected(null)}>やめる</Button>
        </Sheet>
      )}
    </>
  );
}
