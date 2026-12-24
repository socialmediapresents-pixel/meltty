"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, ErrorText, Loading, buttonClass } from "@/components/ui";
import { IS_DEMO } from "@/lib/constants";
import { PUSH_CHANGED, disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { errorMessage } from "@/lib/use-query";

const GUIDE: Record<PushState, string> = {
  on: "この端末で、お知らせ通知を受け取ります。",
  off: "アプリを閉じていても、次のことが分かるようになります。",
  install: "iPhone では、Koiro をホーム画面に追加すると、お知らせ通知を使えます。",
  denied: "端末の設定で、Koiro の通知が止められています。端末の「設定」から通知を許可して、この画面を開き直してください。",
  unsupported: "このブラウザでは、お知らせ通知を使えません。",
};
const INSTALL_STEPS = [
  "Safari の下にある共有ボタン（四角から矢印が出た形）を押す",
  "「ホーム画面に追加」を押し、右上の「追加」を押す",
  "ホーム画面にできた Koiro を開いて、ログインする",
  "この画面をもう一度開いて、「通知をオンにする」を押す",
];

/** この端末の通知のオン・オフ。items は、通知が来るできごと */
export function PushSettings({ items, note }: { items: string[]; note: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (IS_DEMO) return;
    const check = () => document.visibilityState === "visible" && void pushState().then(setState);
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
  const change = async (action: () => Promise<PushState>) => {
    setBusy(true);
    setError("");
    try {
      setState(await action());
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };
  if (IS_DEMO) return <p className="px-4 pt-2 text-sm">試作品では、お知らせ通知は使えません。</p>;
  if (!state) return <Loading />;
  const usable = state === "on" || state === "off";
  return (
    <div className="flex-1 space-y-5 overflow-y-auto px-4 pt-2 pb-6 text-sm leading-relaxed">
      <p role="status" className="text-[15px]">{GUIDE[state]}</p>
      {state === "install" && <ol className="list-decimal space-y-2 pl-5">{INSTALL_STEPS.map((step) => <li key={step}>{step}</li>)}</ol>}
      {usable && <ul className="list-disc space-y-1 pl-5">{items.map((item) => <li key={item}>{item}</li>)}</ul>}
      <ErrorText>{error}</ErrorText>
      {state === "off" && <Button className="w-full" disabled={busy} onClick={() => change(enablePush)}>通知をオンにする</Button>}
      {state === "on" && <Button variant="secondary" className="w-full" disabled={busy} onClick={() => change(() => disablePush().then(pushState))}>通知をオフにする</Button>}
      {usable && <p className="text-xs text-ink-soft">{note}</p>}
    </div>
  );
}

/** この端末でまだ通知を受け取れないときだけ出す案内 */
export function PushInvite({ href, children }: { href: string; children: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (IS_DEMO) return;
    const check = () => void pushState().then((state) => setShow(state === "off" || state === "install"));
    check();
    window.addEventListener(PUSH_CHANGED, check);
    return () => window.removeEventListener(PUSH_CHANGED, check);
  }, []);
  if (!show) return null;
  return (
    <section aria-label="お知らせ通知" className="rounded-2xl bg-mist p-4">
      <p className="flex items-start gap-3 text-sm leading-relaxed"><Bell aria-hidden className="mt-0.5 size-5 shrink-0 text-violet" />{children}</p>
      <Link href={href} className={buttonClass("secondary", "mt-3 w-full")}>通知をオンにする</Link>
    </section>
  );
}
