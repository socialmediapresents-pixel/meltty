import type { Account } from "./types";

/** ログイン状態と登録の進み具合から、いるべき画面を決める */
export function nextStep(me: Account | null): string {
  if (!me) return "/login";
  if (me.role === "admin") return "/admin";
  if (!me.ageVerifiedAt) return "/age-check";
  if (!me.photos.length) return "/onboarding";
  return "/discover";
}
