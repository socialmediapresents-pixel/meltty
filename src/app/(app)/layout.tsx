"use client";

import { MessageCircle, Newspaper, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { BannerAd } from "@/components/ads";
import { Loading, Screen } from "@/components/ui";
import { nextStep } from "@/lib/next-step";
import { answerWhere, onPushTap, syncPush } from "@/lib/push";
import { useQuery } from "@/lib/use-query";

const TABS = [
  { href: "/board", label: "掲示板", icon: Newspaper },
  { href: "/search", label: "さがす", icon: Search },
  { href: "/talks", label: "トーク", icon: MessageCircle },
  { href: "/me", label: "マイページ", icon: UserRound },
];

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me } = useQuery((repo) => repo.getMe());
  const target = me === undefined ? null : nextStep(me);
  const allowed = target === "/board";
  useEffect(() => {
    if (target && !allowed) router.replace(target);
  }, [target, allowed, router]);
  useEffect(() => {
    if (allowed) syncPush().catch(() => undefined); // 失敗しても、次に開いたときにやり直す
  }, [allowed]);
  useEffect(answerWhere, []);
  useEffect(() => (allowed ? onPushTap((to) => router.push(to)) : undefined), [allowed, router]);

  if (!allowed) return <Screen><Loading /></Screen>;
  // チャットとスレッドは入力欄と広告の押し間違いを防ぐため、バナーを出さない
  const chatting = path.startsWith("/chat/") || path.startsWith("/board/");
  return (
    <Screen>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      {!chatting && <><BannerAd /><TabBar path={path} /></>}
    </Screen>
  );
}

function TabBar({ path }: { path: string }) {
  const { data: talks = [] } = useQuery((repo) => repo.listTalks());
  const { data: requests } = useQuery((repo) => repo.listRequests());
  const news = talks.reduce((sum, m) => sum + m.unread, 0) + (requests?.received.length ?? 0);
  return (
    <nav aria-label="メインメニュー" className="grid shrink-0 grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      {TABS.map(({ href, label, icon: Icon }) => {
        const on = path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${on ? "text-violet" : "text-ink-soft"}`}>
            <span className="relative">
              <Icon className="size-6" strokeWidth={on ? 2.2 : 1.7} />
              {href === "/talks" && news > 0 && <span className="absolute -top-1 -right-3 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-rose px-1 text-[10px] text-white"><span className="sr-only">新着</span>{news}</span>}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
