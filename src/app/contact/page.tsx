"use client";

import { useState } from "react";
import { Button, Loading, PageHeader, Screen } from "@/components/ui";
import { IS_DEMO } from "@/lib/constants";
import { useQuery } from "@/lib/use-query";

const TOPICS = [
  ["ログインできない", "登録したメールアドレスを書いてください。パスワードは書かないでください。"],
  ["凍結の見直し", "ニックネームと、見直してほしい理由を書いてください。"],
  ["投稿や写真を消してほしい", "スレッドの題名と、消してほしい部分、その理由を書いてください。会員でない方も送れます。"],
  ["そのほか", "困っていることや、気づいたことを書いてください。"],
] as const;

/** ログインできない人や、会員ではない人も使う */
export default function ContactPage() {
  const { data: email } = useQuery((repo) => repo.getContact());
  const [copied, setCopied] = useState("");
  return (
    <Screen>
      <PageHeader title="お問い合わせ" back="/me" />
      {email === undefined ? <Loading /> : (
        <main className="flex-1 overflow-y-auto px-5 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          {email ? (
            <>
              <p className="text-sm leading-relaxed">メールで受け付けています。用件を押すと、メールの画面が開きます。</p>
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {TOPICS.map(([title, hint]) => (
                  <li key={title}><a href={`mailto:${email}?subject=${encodeURIComponent(`Koiro：${title}`)}`} className="block py-4"><span className="font-bold text-violet underline">{title}</span><span className="mt-1 block text-sm leading-relaxed text-ink-soft">{hint}</span></a></li>
                ))}
              </ul>
              <p className="mt-6 text-sm">メールの画面が開かないときは、このアドレスに送ってください。</p>
              <p className="mt-1 font-bold break-all select-all">{email}</p>
              <Button variant="secondary" className="mt-3 w-full" onClick={() => navigator.clipboard.writeText(email).then(() => setCopied("コピーしました"), () => setCopied("コピーできませんでした。アドレスを長押ししてください。"))}>アドレスをコピー</Button>
              <p role="status" className="mt-2 min-h-5 text-center text-sm text-ink-soft">{copied}</p>
            </>
          ) : <p className="text-sm leading-relaxed">{IS_DEMO ? "試作品では、問い合わせを受け付けていません。" : "問い合わせ先は、ただいま準備中です。"}</p>}
          <p className="mt-6 rounded-2xl bg-mist p-4 text-sm leading-relaxed">いやな思いをしたときは、トークや投稿の「…」から通報とブロックができます。危険を感じたら、すぐに警察（110番）に連絡してください。</p>
        </main>
      )}
    </Screen>
  );
}
