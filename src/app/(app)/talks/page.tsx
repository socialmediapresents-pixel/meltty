"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { SponsorAd } from "@/components/ads";
import { Avatar } from "@/components/avatar";
import { AnswerButtons, MemberSheet, useAnswer } from "@/components/member-sheet";
import { ErrorText, Loading, PageHeader, buttonClass } from "@/components/ui";
import { IS_DEMO, TOPICS } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { dateKey, formatAgo, formatDate, formatTime } from "@/lib/date";
import { pushState } from "@/lib/push";
import type { PublicProfile, RequestView, TalkSummary } from "@/lib/types";
import { errorMessage, useQuery } from "@/lib/use-query";
import { detailPath } from "@/lib/paths";

export default function TalksPage() {
  const { data: talks } = useQuery((repo) => repo.listTalks());
  const { data: requests } = useQuery((repo) => repo.listRequests());
  const [selected, setSelected] = useState<PublicProfile | null>(null);
  const [cancelError, setCancelError] = useState("");
  const { answer, error, adSheet } = useAnswer();
  const [canNotify, setCanNotify] = useState(false);
  useEffect(() => {
    if (!IS_DEMO) void pushState().then((state) => setCanNotify(state === "off" || state === "install"));
  }, []);
  if (!talks || !requests) return <Loading />;
  const { received, sent } = requests;
  const cancel = (id: string) => getRepository().cancelRequest(id).then(() => setCancelError(""), (e) => setCancelError(errorMessage(e)));
  return (
    <>
      <PageHeader title="トーク" />
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pt-1 pb-6">
        <ErrorText>{error || cancelError}</ErrorText>
        {canNotify && (
          <section aria-label="お知らせ通知" className="rounded-2xl bg-mist p-4">
            <p className="flex items-start gap-3 text-sm leading-relaxed"><Bell aria-hidden className="mt-0.5 size-5 shrink-0 text-violet" />この端末は、まだ通知を受け取れません。オンにすると、トークが届いたときに分かります。</p>
            <Link href="/me/notifications" className={buttonClass("secondary", "mt-3 w-full")}>通知をオンにする</Link>
          </section>
        )}
        {received.length > 0 && (
          <section aria-label="届いた申し込み">
            <h2 className="mb-2 font-bold">届いた申し込み</h2>
            <ul className="space-y-3">
              {received.map((r) => (
                <li key={r.id} data-testid="received" className="rounded-2xl bg-lilac p-4">
                  <PartnerButton request={r} text={`「${TOPICS[r.topic].label}」の話をしたいそうです`} onOpen={setSelected} />
                  <div className="mt-3"><AnswerButtons request={r} answer={answer} /></div>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-soft">断っても、相手には知らされません。</p>
          </section>
        )}
        <SponsorAd slot={0} />
        {talks.length > 0 ? <ul aria-label="続いているトーク" className="divide-y divide-line">{talks.map((t) => <TalkRow key={t.talk.id} item={t} />)}</ul> : (
          <div>
            <p className="text-sm leading-relaxed text-ink-soft">いま続いているトークはありません。掲示板や「さがす」で気になる人を見つけたら、トークを申し込めます。</p>
            <Link href="/search" className={buttonClass("primary", "mt-4 w-full")}>話す相手をさがす</Link>
          </div>
        )}
        {sent.length > 0 && (
          <section aria-label="返事を待っています">
            <h2 className="font-bold">返事を待っています</h2>
            <ul className="divide-y divide-line">
              {sent.map((r) => (
                <li key={r.id} data-testid="sent" className="flex items-center gap-2 py-3">
                  <PartnerButton request={r} text={`「${TOPICS[r.topic].label}」で申し込み中`} onOpen={setSelected} />
                  <button type="button" onClick={() => cancel(r.id)} className="min-h-11 shrink-0 px-2 text-sm text-ink-soft underline">取り消す</button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {selected && !adSheet && <MemberSheet profile={selected} onClose={() => setSelected(null)} />}
      {adSheet}
    </>
  );
}

function PartnerButton({ request: { partner, at }, text, onOpen }: { request: RequestView; text: string; onOpen: (profile: PublicProfile) => void }) {
  return (
    <button type="button" aria-label={`${partner.nickname}さんのプロフィール`} onClick={() => onOpen(partner)} className="flex w-full min-w-0 flex-1 items-center gap-3 text-left">
      <Avatar id={partner.avatar} photo={partner.photo} className="size-12" />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2"><b className="truncate">{partner.nickname}</b><time className="shrink-0 text-xs text-ink-soft">{formatAgo(at, new Date())}</time></span>
        <span className="mt-0.5 block text-sm">{text}</span>
      </span>
    </button>
  );
}

function TalkRow({ item: { talk, partner, lastMessage, unread } }: { item: TalkSummary }) {
  const at = lastMessage?.at ?? talk.createdAt;
  const isToday = dateKey(new Date(at)) === dateKey(new Date());
  return (
    <li>
      <Link href={detailPath("chat", talk.id)} className="flex items-center gap-3 py-3">
        <Avatar id={partner.avatar} photo={partner.photo} className="size-14" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2"><b className="truncate">{partner.nickname}</b><span className="shrink-0 text-xs text-ink-soft">{TOPICS[talk.topic].label}</span><time className="ml-auto shrink-0 text-xs text-ink-soft">{isToday ? formatTime(at) : formatDate(at)}</time></span>
          <span className="mt-0.5 flex items-center gap-2"><span className={`flex-1 truncate text-sm ${unread || !lastMessage ? "font-bold" : "text-ink-soft"}`}>{lastMessage?.body ?? "トークが始まりました"}</span>{unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-rose px-1.5 text-[11px] font-bold text-white"><span className="sr-only">未読</span>{unread}</span>}</span>
        </span>
      </Link>
    </li>
  );
}
