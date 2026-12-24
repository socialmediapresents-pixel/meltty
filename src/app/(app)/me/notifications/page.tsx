"use client";

import { useEffect, useState } from "react";
import { Button, ErrorText, Loading, PageHeader } from "@/components/ui";
import { IS_DEMO } from "@/lib/constants";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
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
  "マイページの「お知らせ通知」で、「通知をオンにする」を押す",
];

export default function NotificationsPage() {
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
  return (
    <>
      <PageHeader title="お知らせ通知" back="/me" />
      {IS_DEMO ? <p className="px-4 pt-2 text-sm">試作品では、お知らせ通知は使えません。</p> : !state ? <Loading /> : (
        <div className="flex-1 space-y-5 overflow-y-auto px-4 pt-2 pb-6 text-sm leading-relaxed">
          <p role="status" className="text-[15px]">{GUIDE[state]}</p>
          {state === "install" && <ol className="list-decimal space-y-2 pl-5">{INSTALL_STEPS.map((step) => <li key={step}>{step}</li>)}</ol>}
          {(state === "on" || state === "off") && (
            <ul className="list-disc space-y-1 pl-5">
              <li>トークの申し込みが届いた</li>
              <li>申し込みが OK された</li>
              <li>メッセージが届いた</li>
            </ul>
          )}
          <ErrorText>{error}</ErrorText>
          {state === "off" && <Button className="w-full" disabled={busy} onClick={() => change(enablePush)}>通知をオンにする</Button>}
          {state === "on" && <Button variant="secondary" className="w-full" disabled={busy} onClick={() => change(() => disablePush().then(pushState))}>通知をオフにする</Button>}
          {(state === "on" || state === "off") && <p className="text-xs text-ink-soft">通知には相手のニックネームが出ます。メッセージの中身は出ません。</p>}
        </div>
      )}
    </>
  );
}
