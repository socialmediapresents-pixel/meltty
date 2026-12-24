"use client";

import { Button, Loading } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { useQuery } from "@/lib/use-query";

export default function AdminPhotos() {
  const { data: photos } = useQuery((repo) => repo.listPendingPhotos());
  if (!photos) return <Loading />;
  return (
    <>
      <h1 className="text-xl font-bold">写真の確認</h1>
      <p className="text-sm leading-relaxed text-ink-soft">許可するまで、ほかの会員には見えません。QRコード、連絡先、個人が分かるもの、性的な内容、出会いを誘う内容がないか見てください。掲示板の写真は、人の顔や体が写ったものも許可しません。</p>
      {photos.length === 0 && <p className="text-sm">確認待ちの写真はありません。</p>}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {photos.map((p) => (
          <li key={`${p.kind}-${p.id}`} className="rounded-2xl bg-white p-5" data-testid="pending-photo">
            <div role="img" aria-label="確認待ちの写真" className={`mx-auto rounded-xl bg-mist bg-contain bg-center bg-no-repeat ${p.kind === "icon" ? "size-48" : "aspect-4/3 w-full"}`} style={{ backgroundImage: `url("${p.photo}")` }} />
            <p className="mt-3 text-xs text-ink-soft">{{ icon: "アイコン", thread: "掲示板のスレッド", post: "掲示板の返信" }[p.kind]}・{p.nickname}</p>
            {p.title && <p className="mt-0.5 line-clamp-3 font-bold">{p.title}</p>}
            <div className="mt-3 flex gap-2"><Button compact className="flex-1" onClick={() => getRepository().reviewPhoto(p.kind, p.id, true)}>許可</Button><Button variant="secondary" compact className="flex-1" onClick={() => getRepository().reviewPhoto(p.kind, p.id, false)}>写真を消す</Button></div>
          </li>
        ))}
      </ul>
    </>
  );
}
