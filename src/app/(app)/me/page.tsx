"use client";

import { Ban, ChevronRight, FileText, LogOut, UserPen, UserX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SponsorAd } from "@/components/ads";
import { Photo } from "@/components/photo";
import { Sheet } from "@/components/sheet";
import { Button, ErrorText, Loading, PageHeader } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { ageOn } from "@/lib/date";
import { errorMessage, useQuery } from "@/lib/use-query";

const ROW = "flex min-h-14 w-full items-center gap-4 text-left text-[15px]";

export default function MyPage() {
  const { data: me } = useQuery((repo) => repo.getMe());
  const [leaving, setLeaving] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState("");
  if (!me) return <Loading />;
  const links = [
    { href: "/me/edit", label: "プロフィールを編集", icon: UserPen },
    { href: "/me/blocked", label: "ブロックした人", icon: Ban },
    { href: "/legal", label: "利用規約・プライバシー", icon: FileText },
  ];
  return (
    <>
      <PageHeader title="マイページ" />
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pt-2 pb-6">
        <section className="flex items-center gap-4">
          <span className="brand-gradient size-22 shrink-0 rounded-full p-0.5"><span className="block size-full overflow-hidden rounded-full border-2 border-white"><Photo src={me.photos[0]} alt="あなたのメイン写真" /></span></span>
          <div className="min-w-0"><h2 className="text-xl font-bold">{me.nickname}<span className="ml-2 text-base font-normal">{me.birthdate && ageOn(me.birthdate, new Date())}歳</span></h2><p className="mt-1 text-sm text-ink-soft">{me.prefecture}{me.job && `・${me.job}`}</p><p className="mt-1 text-xs text-ink-soft">年齢確認済み（デモ）</p></div>
        </section>
        <SponsorAd slot={1} />
        <nav aria-label="設定" className="divide-y divide-line">
          {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={ROW}><Icon className="size-5 text-violet" /><span className="flex-1">{label}</span><ChevronRight className="size-4 text-ink-soft" /></Link>)}
          <button type="button" className={ROW} onClick={() => getRepository().signOut()}><LogOut className="size-5 text-violet" />ログアウト</button>
          <button type="button" className={`${ROW} text-ink-soft`} onClick={() => setLeaving(true)}><UserX className="size-5" />退会する</button>
        </nav>
      </div>
      {leaving && (
        <Sheet title="退会しますか？" onClose={() => setLeaving(false)}>
          <div className="space-y-4">
            <p className="text-sm leading-relaxed">プロフィール、いいね、マッチング、チャットがすべて削除されます。元に戻すことはできません。</p>
            <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} className="size-5 accent-violet" />削除されることを確認しました</label>
            <ErrorText>{error}</ErrorText>
            <Button variant="danger" disabled={!understood} className="w-full" onClick={() => getRepository().withdraw().catch((e) => setError(errorMessage(e)))}>退会する</Button>
            <Button variant="secondary" className="w-full" onClick={() => setLeaving(false)}>やめる</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
