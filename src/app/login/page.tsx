"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, ErrorText, Field } from "@/components/ui";
import { DEMO_PASSWORD, IS_DEMO } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { errorMessage } from "@/lib/use-query";

const DEMO_ACCOUNTS = [
  { label: "会員A", email: "demo-a@example.com" },
  { label: "会員B", email: "demo-b@example.com" },
  { label: "管理者", email: "admin@example.com" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  // ログイン後の移動は AuthShell が行う
  const login = (address: string, pass: string) => getRepository().signIn(address, pass).catch((e) => setError(errorMessage(e)));

  return (
    <AuthShell title="ログイン" step="guest" back="/">
      {() => (
        <>
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void login(email, password); }}>
            <Field label="メールアドレス"><input className="field" type="email" autoComplete={IS_DEMO ? "off" : "email"} required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="パスワード" hint={IS_DEMO ? `試作品では全員共通で ${DEMO_PASSWORD} です。` : undefined}><input className="field" type="password" autoComplete={IS_DEMO ? "off" : "current-password"} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="w-full">ログイン</Button>
          </form>
          {IS_DEMO ? <section className="mt-8 rounded-2xl bg-mist p-4">
            <h2 className="text-sm font-bold">デモ用アカウントですぐ試す</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((a) => <Button key={a.email} variant="secondary" compact onClick={() => login(a.email, DEMO_PASSWORD)}>{a.label}</Button>)}
            </div>
          </section> : <p className="mt-6 text-center text-sm"><Link href="/reset-password" className="text-violet underline">パスワードを忘れた方</Link></p>}
          <p className="mt-6 text-center text-sm">はじめての方は<Link href="/signup" className="ml-1 font-bold text-violet underline">会員登録</Link></p>
          <p className="mt-2 text-center text-sm"><Link href="/contact" className="inline-flex min-h-11 items-center text-violet underline">お問い合わせ</Link></p>
        </>
      )}
    </AuthShell>
  );
}
