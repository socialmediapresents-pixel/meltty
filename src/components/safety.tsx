"use client";

import { Ban, DoorOpen, Flag } from "lucide-react";
import { useState } from "react";
import { getRepository } from "@/lib/data";
import { REPORT_REASONS, type PostRef, type PublicProfile, type ReportReason } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Sheet } from "./sheet";
import { Button, ErrorText } from "./ui";

/** トークの終了、通報、ブロック。掲示板から開くときは talkId の代わりに post を渡す */
export function SafetySheet({ profile, talkId, post, onClose, onLeft }: { profile: PublicProfile; talkId?: string; post?: PostRef; onClose: () => void; onLeft: () => void }) {
  const [step, setStep] = useState<"menu" | "end" | "report" | "reported" | "block">("menu");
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
  const block = () => run(() => getRepository().block(profile.id), onLeft);
  const end = () => run(async () => { if (talkId) await getRepository().endTalk(talkId); }, onLeft);
  const titles = { menu: `${name}について`, end: "トークを終えますか？", report: post ? "この投稿を通報" : `${name}を通報`, reported: "通報を受け付けました", block: `${name}をブロック` };

  return (
    <Sheet title={titles[step]} onClose={onClose}>
      <div className="space-y-4">
        {step === "menu" && (
          <div className="divide-y divide-line">
            {talkId && <button type="button" onClick={() => setStep("end")} className="flex min-h-16 w-full items-center gap-4 text-left"><DoorOpen className="size-5 text-ink-soft" /><span><b className="block text-[15px]">トークを終える</b><span className="text-xs text-ink-soft">お互いにこのトークを開けなくなります</span></span></button>}
            <button type="button" onClick={() => setStep("report")} className="flex min-h-16 w-full items-center gap-4 text-left"><Flag className="size-5 text-ink-soft" /><span><b className="block text-[15px]">通報する</b><span className="text-xs text-ink-soft">運営が内容を確認します。相手には知らされません</span></span></button>
            <button type="button" onClick={() => setStep("block")} className="flex min-h-16 w-full items-center gap-4 text-left"><Ban className="size-5 text-ink-soft" /><span><b className="block text-[15px]">ブロックする</b><span className="text-xs text-ink-soft">トークを終え、掲示板の投稿もお互いに見えなくします</span></span></button>
          </div>
        )}
        {step === "end" && (
          <>
            <p className="text-sm leading-relaxed">このトークは、お互いに開けなくなります。同じ人とは、もう一度つながることはありません。</p>
            <Button onClick={end} className="w-full">トークを終える</Button>
            <Button variant="secondary" onClick={() => setStep("menu")} className="w-full">やめる</Button>
          </>
        )}
        {step === "report" && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (reason) void run(() => getRepository().report(profile.id, reason, detail, post), () => setStep("reported")); }}>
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
            <p className="text-sm leading-relaxed">続いているトークを終え、今後つながらないようにします。掲示板の投稿も、お互いに見えなくなります。ブロックはマイページから解除できます。</p>
            <Button variant="danger" onClick={block} className="w-full">ブロックする</Button>
            <Button variant="secondary" onClick={() => setStep("menu")} className="w-full">やめる</Button>
          </>
        )}
        <ErrorText>{error}</ErrorText>
      </div>
    </Sheet>
  );
}
