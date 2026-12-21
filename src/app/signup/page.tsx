"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, ErrorText, Field } from "@/components/ui";
import { DEMO_EMAIL_DOMAIN, DEMO_PASSWORD, MAX_NICKNAME } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { Gender } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";

export default function SignUpPage() {
  const [form, setForm] = useState({ email: `test1@${DEMO_EMAIL_DOMAIN}`, password: DEMO_PASSWORD, nickname: "", gender: "" as Gender | "" });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");

  return (
    <AuthShell title="会員登録" step="guest" back="/">
      {() => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.gender) return setError("性別を選んでください。");
            getRepository().signUp({ ...form, gender: form.gender }).catch((err) => setError(errorMessage(err)));
          }}
        >
          <p className="rounded-2xl bg-lilac px-4 py-3 text-sm leading-relaxed">試作品です。本名や普段のメールアドレスは入力せず、架空の内容で登録してください。入力内容はこのブラウザの中だけに保存されます。</p>
          <Field label="メールアドレス" hint={`@${DEMO_EMAIL_DOMAIN} の架空アドレスだけを登録できます。`}><input className="field" type="email" autoComplete="off" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="パスワード" hint={`試作品では全員共通で ${DEMO_PASSWORD} です。`}><input className="field" type="text" autoComplete="off" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <Field label="ニックネーム"><input className="field" autoComplete="off" required maxLength={MAX_NICKNAME} value={form.nickname} placeholder="例：あおい" onChange={(e) => setForm({ ...form, nickname: e.target.value })} /></Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-bold">性別</legend>
            <div className="grid grid-cols-2 gap-3">
              {([["female", "女性"], ["male", "男性"]] as const).map(([value, label]) => (
                <label key={value} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-line font-bold has-checked:border-violet has-checked:bg-lilac"><input type="radio" name="gender" className="size-4 accent-violet" checked={form.gender === value} onChange={() => setForm({ ...form, gender: value })} />{label}</label>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-ink-soft">登録後は変更できません。</p>
          </fieldset>
          <label className="flex items-start gap-3 text-sm leading-relaxed"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-violet" /><span>18歳以上で、<Link href="/legal" className="text-violet underline">利用規約とプライバシーポリシー（下書き）</Link>に同意します</span></label>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full">年齢確認へ進む</Button>
        </form>
      )}
    </AuthShell>
  );
}
