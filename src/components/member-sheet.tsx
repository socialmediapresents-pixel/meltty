"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MAX_WAITING_REQUESTS, REQUEST_DAYS, TOPICS, TOPIC_IDS, type TopicId } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { Ad, PublicProfile, RequestView } from "@/lib/types";
import { errorMessage, useQuery } from "@/lib/use-query";
import { detailPath } from "@/lib/paths";
import { TalkAdContent } from "./ads";
import { LimitError, QuotaNote } from "./plan";
import { ProfileDetail } from "./profile-view";
import { SafetySheet } from "./safety";
import { Sheet } from "./sheet";
import { Button, Field, buttonClass } from "./ui";

/** 届いた申し込みに返事をする。OK するとトークを開く。広告を出す回は、adSheet を見せてから進む */
export function useAnswer() {
  const router = useRouter();
  const [ready, setReady] = useState<{ talkId: string; ad: Ad } | null>(null);
  const [error, setError] = useState("");
  const answer = async (request: RequestView, accept: boolean) => {
    setError("");
    try {
      if (!accept) return await getRepository().declineRequest(request.id);
      const { talk, ad } = await getRepository().acceptRequest(request.id);
      if (ad) setReady({ talkId: talk.id, ad });
      else router.push(detailPath("chat", talk.id));
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const open = () => ready && router.push(detailPath("chat", ready.talkId));
  const adSheet = ready && (
    <Sheet title="トークの準備ができました" onClose={open}>
      <TalkAdContent ad={ready.ad} />
      <Button className="mt-4 w-full" onClick={open}>トークへ進む</Button>
    </Sheet>
  );
  return { answer, error, adSheet };
}

export function AnswerButtons({ request, answer }: { request: RequestView; answer: (request: RequestView, accept: boolean) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button variant="secondary" onClick={() => answer(request, false)}>断る</Button>
      <Button onClick={() => answer(request, true)}>OKして話す</Button>
    </div>
  );
}

/** ほかの会員のプロフィール。ここからトークを申し込む・返事をする */
export function MemberSheet({ profile, topic, onClose }: { profile: PublicProfile; topic?: TopicId | null; onClose: () => void }) {
  const { data: relation } = useQuery((repo) => repo.getRelation(profile.id), profile.id);
  const choices = topic || profile.topics.length ? [...new Set([...(topic ? [topic] : []), ...profile.topics])] : TOPIC_IDS;
  const [chosen, setChosen] = useState<TopicId>(choices[0] ?? "chat");
  const [ad, setAd] = useState<Ad | null>(null);
  const [error, setError] = useState("");
  const [safety, setSafety] = useState(false);
  const { answer, error: answerError, adSheet } = useAnswer();
  if (adSheet) return adSheet;
  if (safety) return <SafetySheet profile={profile} onClose={onClose} onLeft={onClose} />;

  const request = async () => {
    try {
      setAd(await getRepository().requestTalk(profile.id, chosen));
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Sheet title={`${profile.nickname}さん`} onClose={onClose}>
      <ProfileDetail profile={profile} />
      <div className="mt-5 space-y-3 border-t border-line pt-5" aria-live="polite">
        {relation?.state === "new" && (
          <>
            <Field label="話したいこと"><select className="field" value={chosen} onChange={(e) => setChosen(e.target.value as TopicId)}>{choices.map((id) => <option key={id} value={id}>{TOPICS[id].label}</option>)}</select></Field>
            <LimitError>{error}</LimitError>
            <Button className="w-full" onClick={request}>トークを申し込む</Button>
            <p className="text-xs leading-relaxed text-ink-soft">相手がOKすると、トークが始まります。同じ人に申し込めるのは一度だけで、返事を待てるのは{MAX_WAITING_REQUESTS}人までです。<QuotaNote kind="talks" /></p>
          </>
        )}
        {relation?.state === "sent" && (
          <>
            <p className="font-bold">申し込みました。返事を待っています。</p>
            <p className="text-sm leading-relaxed text-ink-soft">返事がないまま{REQUEST_DAYS}日たつと、申し込みは消えます。断られたかどうかは表示されません。</p>
          </>
        )}
        {relation?.state === "received" && (
          <>
            <p className="font-bold">「{TOPICS[relation.request.topic].label}」の話をしたいそうです。</p>
            <LimitError>{answerError}</LimitError>
            <AnswerButtons request={relation.request} answer={answer} />
            <p className="text-xs text-ink-soft">断っても、相手には知らされません。</p>
          </>
        )}
        {relation?.state === "talking" && (
          <>
            <p className="font-bold">この人とトークができます。</p>
            <Link href={detailPath("chat", relation.talkId)} className={buttonClass("primary", "w-full")}>トークを開く</Link>
          </>
        )}
        {relation?.state === "closed" && <p className="text-sm text-ink-soft">この人には、トークを申し込めません。</p>}
        {ad && <TalkAdContent ad={ad} />}
        <button type="button" onClick={() => setSafety(true)} className="min-h-11 w-full text-sm text-ink-soft underline">通報・ブロック</button>
      </div>
    </Sheet>
  );
}
