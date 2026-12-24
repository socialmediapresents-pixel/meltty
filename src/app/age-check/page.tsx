"use client";

import { IdCard, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, ErrorText, Field } from "@/components/ui";
import { IS_DEMO } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { errorMessage } from "@/lib/use-query";

export default function AgeCheckPage() {
  const [birthdate, setBirthdate] = useState("");
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  return (
    <AuthShell title="年齢確認" step="/age-check">
      {() => (
        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); getRepository().verifyAge(birthdate).catch((err) => setError(errorMessage(err))); }}>
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lilac text-violet"><ShieldCheck className="size-6" /></span>
            <p className="text-sm leading-relaxed">安心して使えるように、全員に年齢確認をお願いしています。18歳未満の方は利用できません。</p>
          </div>
          <Field label="生年月日" hint={IS_DEMO ? "試作品のため、架空の日付を入力してください。ほかの会員には表示されません。" : "ほかの会員には表示されません。入力できるのは一度だけなので、間違いがないか確認してください。"}><input className="field appearance-none" type="date" required min="1926-01-01" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} /></Field>
          {IS_DEMO && <section>
            <h2 className="text-sm font-bold">本人確認書類</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">本番では、ここで専門の本人確認サービスに接続します。試作品に書類を送る機能はありません。</p>
            <button type="button" aria-pressed={checked} onClick={() => setChecked(true)} className={`mt-3 flex min-h-20 w-full items-center gap-4 rounded-2xl border px-4 text-left ${checked ? "border-violet bg-lilac" : "border-dashed border-ink-soft/40"}`}>
              <IdCard className="size-7 text-violet" />
              <span className="text-sm font-bold">{checked ? "サンプル書類を提出しました" : "サンプル書類で確認を試す"}</span>
            </button>
          </section>}
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={(IS_DEMO && !checked) || !birthdate} className="w-full">確認して次へ</Button>
          <Button variant="quiet" className="w-full" onClick={() => getRepository().signOut()}>ログアウト</Button>
        </form>
      )}
    </AuthShell>
  );
}
