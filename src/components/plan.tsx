"use client";

import Link from "next/link";
import { LIMIT_HINT } from "@/lib/plan";
import { useQuery } from "@/lib/use-query";
import { ErrorText } from "./ui";

/** 今日の残り回数。プレミアムのときは何も出さない */
export function QuotaNote({ kind }: { kind: "talks" | "photos" }) {
  const { data: plan } = useQuery((repo) => repo.getPlan());
  const left = kind === "talks" ? plan?.talksLeft : plan?.photosLeft;
  if (left === undefined || left === null) return null;
  return <span data-testid="quota">{kind === "talks" ? `トークの申し込みは、今日あと${left}人です。` : `写真は、今日あと${left}枚です。`}</span>;
}

/** 上限に達したエラーのときだけ、プランへのリンクを添える */
export function LimitError({ children }: { children: string }) {
  return (
    <>
      <ErrorText>{children}</ErrorText>
      {children.includes(LIMIT_HINT) && <Link href="/premium" className="mt-1 flex min-h-11 items-center justify-center text-sm font-bold text-violet underline">プレミアムプランを見る</Link>}
    </>
  );
}
