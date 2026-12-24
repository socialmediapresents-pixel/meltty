"use client";

import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { Button, ErrorText, Field } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { errorMessage } from "@/lib/use-query";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  return (
    <AuthShell title="パスワードを決め直す" step="guest" back="/login">
      {() => sent ? <p className="text-sm leading-relaxed" role="status">登録のあるメールアドレスなら、メールが届きます。メールのリンクを開いて、新しいパスワードを決めてください。</p> : (
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); getRepository().requestPasswordReset(email).then(() => setSent(true), (err) => setError(errorMessage(err))); }}>
          <Field label="メールアドレス"><input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full">メールを送る</Button>
        </form>
      )}
    </AuthShell>
  );
}
