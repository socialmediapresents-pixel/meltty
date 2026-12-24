"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ErrorText, Field, Loading, PageHeader, Screen, buttonClass } from "@/components/ui";
import { MIN_PASSWORD } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { nextStep } from "@/lib/next-step";
import { errorMessage, useQuery } from "@/lib/use-query";

/** メールのリンクから開く画面。リンクが正しければ、ログインした状態になっている */
export default function NewPasswordPage() {
  const router = useRouter();
  const { data: me } = useQuery((repo) => repo.getMe());
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  return (
    <Screen>
      <PageHeader title="新しいパスワード" />
      {me === undefined ? <Loading /> : (
        <main className="flex-1 space-y-5 px-5 pt-3">
          {me === null ? (
            <>
              <p className="text-sm leading-relaxed">リンクの期限が切れているか、すでに使われています。もう一度、メールを送ってください。</p>
              <Link href="/reset-password" className={buttonClass("primary", "w-full")}>メールを送り直す</Link>
            </>
          ) : (
            <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); getRepository().setPassword(password).then(() => router.replace(nextStep(me)), (err) => setError(errorMessage(err))); }}>
              <Field label="新しいパスワード" hint={`${MIN_PASSWORD}文字以上。ほかのサービスと違うものにしてください。`}><input className="field" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              <ErrorText>{error}</ErrorText>
              <Button type="submit" className="w-full">変更する</Button>
            </form>
          )}
        </main>
      )}
    </Screen>
  );
}
