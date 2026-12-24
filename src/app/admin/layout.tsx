"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Loading, Wordmark } from "@/components/ui";
import { ADS_ENABLED, IS_DEMO } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { answerWhere, syncPush } from "@/lib/push";
import { nextStep } from "@/lib/next-step";
import { useQuery } from "@/lib/use-query";

const TABS = [["/admin", "概要"], ["/admin/members", "会員"], ["/admin/photos", "写真"], ["/admin/reports", "通報"], ...(IS_DEMO ? [] : [["/admin/notifications", "通知"] as const]), ...(ADS_ENABLED ? [["/admin/ads", "広告"] as const] : [])] as const;

/** 表示の出し分け。データの権限確認は保存先（リポジトリ）側でも行う */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me } = useQuery((repo) => repo.getMe());
  const target = me === undefined ? null : nextStep(me);
  useEffect(() => {
    if (target && target !== "/admin") router.replace(target);
  }, [target, router]);
  useEffect(() => {
    if (target === "/admin") syncPush().catch(() => undefined);
  }, [target]);
  useEffect(answerWhere, []);
  if (target !== "/admin") return <div className="flex h-dvh"><Loading /></div>;
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)]">
      <header className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto max-w-5xl px-4">
          <div className="flex h-14 items-center gap-3"><Wordmark className="text-2xl" /><span className="flex-1 text-sm text-ink-soft">管理画面{IS_DEMO && "（ダミーデータ）"}</span><button type="button" className="min-h-11 text-sm font-bold" onClick={() => getRepository().signOut()}>ログアウト</button></div>
          <nav aria-label="管理メニュー" className="flex gap-1">
            {TABS.map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={`flex min-h-11 flex-1 items-center justify-center border-b-2 text-sm font-bold sm:flex-none sm:px-6 ${path === href ? "border-violet" : "border-transparent text-ink-soft"}`}>{label}</Link>)}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>
    </div>
  );
}
