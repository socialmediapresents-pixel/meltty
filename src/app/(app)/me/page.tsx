"use client";

import { Ban, Bell, ChevronRight, Crown, FileText, LogOut, Mail, UserPen, UserX } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SponsorAd } from "@/components/ads";
import { Avatar } from "@/components/avatar";
import { Sheet } from "@/components/sheet";
import { Button, ErrorText, Loading, PageHeader } from "@/components/ui";
import { IS_DEMO, PREMIUM_ENABLED } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { errorMessage, useQuery } from "@/lib/use-query";

const ROW = "flex min-h-14 w-full items-center gap-4 text-left text-[15px]";

export default function MyPage() {
  const { data: me } = useQuery((repo) => repo.getMe());
  const [leaving, setLeaving] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState("");
  if (!me?.avatar) return <Loading />;
  const links = [
    { href: "/me/edit", label: "プロフィールを編集", icon: UserPen },
    ...(PREMIUM_ENABLED ? [{ href: "/premium", label: "プレミアムプラン", icon: Crown }] : []),
    ...(IS_DEMO ? [] : [{ href: "/me/notifications", label: "お知らせ通知", icon: Bell }]),
    { href: "/me/blocked", label: "ブロックした人", icon: Ban },
    { href: "/legal", label: "利用規約・プライバシー", icon: FileText },
    { href: "/contact", label: "お問い合わせ", icon: Mail },
  ];
  return (
    <>
      <PageHeader title="マイページ" />
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pt-2 pb-6">
        <section className="flex items-center gap-4">
          <Avatar id={me.avatar} photo={me.photo} className="size-20" />
          <div className="min-w-0"><h2 className="text-xl font-bold">{me.nickname}</h2>{me.bio && <p className="mt-1 text-sm">{me.bio}</p>}<p className="mt-1 text-xs text-ink-soft">18歳以上と申告済み{IS_DEMO && "（デモ）"}{me.photo && !me.photoApproved && "・写真は確認中"}</p></div>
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
            <p className="text-sm leading-relaxed">プロフィール、トーク、掲示板の投稿がすべて削除されます。{PREMIUM_ENABLED && "プレミアムプランも、その場で終わります。"}元に戻すことはできません。</p>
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
