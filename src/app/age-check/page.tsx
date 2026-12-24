"use client";

import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, ErrorText, Field } from "@/components/ui";
import { IS_DEMO } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { errorMessage } from "@/lib/use-query";

export default function AgeCheckPage() {
  const [birthdate, setBirthdate] = useState("");
  const [error, setError] = useState("");
  return (
    <AuthShell title="年齢確認" step="/age-check">
      {() => (
        <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); getRepository().verifyAge(birthdate).catch((err) => setError(errorMessage(err))); }}>
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-lilac text-violet"><ShieldCheck className="size-6" /></span>
            <p className="text-sm leading-relaxed">安心して使えるように、全員に生年月日の申告をお願いしています。18歳未満の方は利用できません。</p>
          </div>
          <Field label="生年月日" hint={IS_DEMO ? "試作品のため、架空の日付を入力してください。ほかの会員には表示されません。" : "ほかの会員には表示されません。入力できるのは一度だけなので、間違いがないか確認してください。"}><input className="field appearance-none" type="date" required min="1926-01-01" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} /></Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={!birthdate} className="w-full">確認して次へ</Button>
          <Button variant="quiet" className="w-full" onClick={() => getRepository().signOut()}>ログアウト</Button>
        </form>
      )}
    </AuthShell>
  );
}
