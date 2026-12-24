import { notFound } from "next/navigation";
import { PREMIUM_ENABLED } from "@/lib/constants";

/** 有料プランを始めるまでは、画面ごと閉じておく */
export default function PremiumLayout({ children }: { children: React.ReactNode }) {
  if (!PREMIUM_ENABLED) notFound();
  return children;
}
