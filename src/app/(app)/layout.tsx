"use client";

import { LayoutGrid, Newspaper, MessageCircle, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { BannerAd } from "@/components/ads";
import { Loading, Screen } from "@/components/ui";
import { nextStep } from "@/lib/next-step";
import { useQuery } from "@/lib/use-query";

const TABS = [
  { href: "/topics", label: "話題", icon: LayoutGrid },
  { href: "/board", label: "掲示板", icon: Newspaper },
  { href: "/talks", label: "トーク", icon: MessageCircle },
  { href: "/me", label: "マイページ", icon: UserRound },
];

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data: me } = useQuery((repo) => repo.getMe());
  const target = me === undefined ? null : nextStep(me);
  const allowed = target === "/topics";
  useEffect(() => {
    if (target && !allowed) router.replace(target);
  }, [target, allowed, router]);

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
  const unread = talks.reduce((sum, m) => sum + m.unread, 0);
  return (
    <nav aria-label="メインメニュー" className="grid shrink-0 grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      {TABS.map(({ href, label, icon: Icon }) => {
        const on = path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${on ? "text-violet" : "text-ink-soft"}`}>
            <span className="relative">
              <Icon className="size-6" strokeWidth={on ? 2.2 : 1.7} />
              {href === "/talks" && unread > 0 && <span className="absolute -top-1 -right-3 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-rose px-1 text-[10px] text-white"><span className="sr-only">未読</span>{unread}</span>}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
