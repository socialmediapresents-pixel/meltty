"use client";

import { Ban, Flag } from "lucide-react";
import { useState } from "react";
import { getRepository } from "@/lib/data";
import { REPORT_REASONS, type PublicProfile, type ReportReason } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Sheet } from "./sheet";
import { Button, ErrorText } from "./ui";

/** 通報とブロック。プロフィール詳細とチャットの両方から開く */
export function SafetySheet({ profile, onClose, onBlocked }: { profile: PublicProfile; onClose: () => void; onBlocked: () => void }) {
  const [step, setStep] = useState<"menu" | "report" | "reported" | "block">("menu");
  const [reason, setReason] = useState<ReportReason | "">("");
  const [detail, setDetail] = useState("");
  const [error, setError] = useState("");
  const name = `${profile.nickname}さん`;

  const run = async (task: () => Promise<void>, after: () => void) => {
    try {
      await task();
      setError("");
      after();
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const block = () => run(() => getRepository().block(profile.id), onBlocked);
  const titles = { menu: `${name}について`, report: `${name}を通報`, reported: "通報を受け付けました", block: `${name}をブロック` };

  return (
    <Sheet title={titles[step]} onClose={onClose}>
      <div className="space-y-4">
        {step === "menu" && (
          <div className="divide-y divide-line">
            <button type="button" onClick={() => setStep("report")} className="flex min-h-16 w-full items-center gap-4 text-left"><Flag className="size-5 text-ink-soft" /><span><b className="block text-[15px]">通報する</b><span className="text-xs text-ink-soft">運営が内容を確認します。相手には知らされません</span></span></button>
            <button type="button" onClick={() => setStep("block")} className="flex min-h-16 w-full items-center gap-4 text-left"><Ban className="size-5 text-ink-soft" /><span><b className="block text-[15px]">ブロックする</b><span className="text-xs text-ink-soft">お互いに表示されなくなり、チャットも終了します</span></span></button>
          </div>
        )}
        {step === "report" && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (reason) void run(() => getRepository().report(profile.id, reason, detail), () => setStep("reported")); }}>
            <fieldset>
              <legend className="mb-1 text-sm font-bold">理由</legend>
              {Object.entries(REPORT_REASONS).map(([key, label]) => (
                <label key={key} className="flex min-h-11 items-center gap-3 text-[15px]"><input type="radio" name="reason" value={key} checked={reason === key} onChange={() => setReason(key as ReportReason)} className="size-5 accent-violet" />{label}</label>
              ))}
            </fieldset>
            <label className="block text-sm font-bold">くわしい状況（任意）<textarea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={500} rows={3} className="field mt-1.5 h-auto py-3 font-normal" /></label>
            <Button type="submit" disabled={!reason} className="w-full">通報する</Button>
          </form>
        )}
        {step === "reported" && (
          <>
            <p className="text-sm leading-relaxed">ご連絡ありがとうございます。相手とのやり取りを終える場合は、あわせてブロックしてください。</p>
            <Button onClick={block} className="w-full">ブロックする</Button>
            <Button variant="secondary" onClick={onClose} className="w-full">閉じる</Button>
          </>
        )}
        {step === "block" && (
          <>
            <p className="text-sm leading-relaxed">お互いのプロフィールが表示されなくなり、マッチングしている場合はチャットも終了します。ブロックはマイページから解除できます。</p>
            <Button variant="danger" onClick={block} className="w-full">ブロックする</Button>
            <Button variant="secondary" onClick={() => setStep("menu")} className="w-full">やめる</Button>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
