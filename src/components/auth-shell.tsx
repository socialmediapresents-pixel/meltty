"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { nextStep } from "@/lib/next-step";
import type { Account } from "@/lib/types";
import { useQuery } from "@/lib/use-query";
import { Loading, PageHeader, Screen } from "./ui";

/**
 * 登録の各段階の画面枠。いまいるべき段階でなければ正しい画面へ送る。
 * step が "guest" の画面はログイン前の人だけが見られる。
 */
export function AuthShell({ title, step, back, children }: { title: string; step: "guest" | "/age-check" | "/onboarding"; back?: string; children: (me: Account | null) => React.ReactNode }) {
  const router = useRouter();
  const { data: me } = useQuery((repo) => repo.getMe());
  const target = me === undefined ? null : nextStep(me);
  const ok = step === "guest" ? target === "/login" : target === step;
  useEffect(() => {
    if (target && !ok) router.replace(target);
  }, [target, ok, router]);
  return (
    <Screen>
      <PageHeader title={title} back={back} />
      {ok && me !== undefined ? <main className="flex-1 overflow-y-auto px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))]">{children(me)}</main> : <Loading />}
    </Screen>
  );
}
