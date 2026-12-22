"use client";

import { Mic, MicOff, Phone, PhoneOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getRepository } from "@/lib/data";
import { formatDuration } from "@/lib/date";
import type { PublicProfile } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Photo } from "./photo";
import { Sheet } from "./sheet";
import { Button, ErrorText } from "./ui";

/** 押し間違いで発信しないよう、かける前に確認する */
export function CallConfirm({ partner, onCall, onClose }: { partner: PublicProfile; onCall: () => void; onClose: () => void }) {
  return (
    <Sheet title={`${partner.nickname}さんに電話しますか？`} onClose={onClose}>
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink-soft">
        <li>通話は無料です。電話番号は相手に伝わりません。</li>
        <li>住所や勤務先、お金の話はしないでください。</li>
        <li>試作品のため、声は実際にはつながりません。マイクも使いません。</li>
      </ul>
      <Button className="mt-5 w-full" onClick={onCall}><Phone className="size-5" />電話をかける</Button>
    </Sheet>
  );
}

/** 呼び出し音（400Hz を1秒鳴らして2秒休む）。戻り値で止める */
function playRingback(): () => void {
  try {
    const context = new AudioContext();
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = 400;
    volume.gain.value = 0;
    for (let i = 0; i < 10; i++) {
      volume.gain.setValueAtTime(0.06, context.currentTime + 0.1 + i * 3);
      volume.gain.setValueAtTime(0, context.currentTime + 1.1 + i * 3);
    }
    tone.connect(volume).connect(context.destination);
    tone.start();
    return () => void context.close().catch(() => {});
  } catch {
    return () => {}; // 音を出せない環境でも通話画面は使えるようにする
  }
}

type Phase = "calling" | "talking" | "missed";

export function CallScreen({ matchId, partner, onEnd }: { matchId: string; partner: PublicProfile; onEnd: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const startedAt = useRef(0);
  const ended = useRef(false);
  const [phase, setPhase] = useState<Phase>("calling");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    let active = true;
    getRepository().placeCall(matchId).then(
      ({ answered }) => {
        if (!active) return;
        startedAt.current = Date.now();
        setPhase(answered ? "talking" : "missed");
      },
      (err) => {
        if (!active) return;
        setError(errorMessage(err));
        setPhase("missed");
      },
    );
    return () => { active = false; };
  }, [matchId]);

  useEffect(() => {
    if (phase === "calling") return playRingback();
    if (phase !== "talking") return;
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt.current) / 1000)), 250);
    return () => clearInterval(timer);
  }, [phase]);

  const end = async () => {
    if (ended.current) return;
    ended.current = true;
    try {
      if (!error) await getRepository().recordCall(matchId, phase === "talking" ? Math.floor((Date.now() - startedAt.current) / 1000) : null);
    } catch {
      // 通話中にチャットが終了した場合。履歴は残さず画面だけ閉じる
    }
    onEnd();
  };

  return (
    <dialog
      ref={dialog}
      aria-label={`${partner.nickname}さんとの通話`}
      onCancel={(e) => { e.preventDefault(); void end(); }}
      className="m-0 mx-auto h-dvh max-h-none w-full max-w-md overflow-hidden bg-ink text-white backdrop:bg-ink"
    >
      <div aria-hidden className="absolute inset-0 scale-110 opacity-50 blur-2xl"><Photo src={partner.photos[0]} /></div>
      <div aria-hidden className="absolute inset-0 bg-linear-to-b from-ink/60 via-violet/25 to-ink/85" />
      <div className="relative flex h-full flex-col items-center justify-between overflow-y-auto px-6 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))] text-center">
        <div>
          <div className={`mx-auto size-40 overflow-hidden rounded-full ring-4 ring-white/80 ${phase === "calling" ? "animate-pulse" : ""}`}><Photo src={partner.photos[0]} /></div>
          <h2 className="mt-6 text-2xl font-bold">{partner.nickname}</h2>
          <p role="status" className="mt-2 text-white/85">{phase === "calling" ? "呼び出し中…" : phase === "talking" ? "通話中" : error ? "電話をかけられませんでした" : "応答がありませんでした"}</p>
          {phase === "talking" && <p role="timer" className="mt-1 text-xl tabular-nums">{formatDuration(seconds)}</p>}
          <ErrorText>{error}</ErrorText>
        </div>
        <div className="w-full">
          <p className="mb-8 text-xs text-white/75">試作品のため、声は実際にはつながりません。</p>
          <div className="flex items-start justify-center gap-14">
            {phase === "talking" && (
              <button type="button" aria-pressed={muted} onClick={() => setMuted(!muted)} className="flex w-20 flex-col items-center gap-2 text-xs">
                <span className={`grid size-18 place-items-center rounded-full ${muted ? "bg-white text-ink" : "bg-white/20"}`}>{muted ? <MicOff /> : <Mic />}</span>ミュート
              </button>
            )}
            <button type="button" onClick={() => void end()} className="flex w-20 flex-col items-center gap-2 text-xs">
              <span className="grid size-18 place-items-center rounded-full bg-red-600"><PhoneOff /></span>{phase === "missed" ? "閉じる" : "通話を終了"}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
