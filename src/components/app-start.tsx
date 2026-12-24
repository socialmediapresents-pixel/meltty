"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { nextStep } from "@/lib/next-step";
import { useQuery } from "@/lib/use-query";

/** アプリはいつも最初の画面から始まるので、ログイン中の人をすぐ続きの画面へ送る */
export function AppStart() {
  const router = useRouter();
  const { data: me } = useQuery((repo) => repo.getMe());
  useEffect(() => {
    if (me) router.replace(nextStep(me));
  }, [me, router]);
  return null;
}
