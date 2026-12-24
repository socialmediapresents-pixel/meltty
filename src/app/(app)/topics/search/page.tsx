"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { LimitError, QuotaNote } from "@/components/plan";
import { PrefectureSelect } from "@/components/prefecture-select";
import { ProfileDetail } from "@/components/profile-view";
import { Sheet } from "@/components/sheet";
import { useStartTalk } from "@/components/start-talk";
import { Button, Field, Loading, PageHeader } from "@/components/ui";
import { TOPICS, TOPIC_IDS, type Prefecture, type TopicId } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { PublicProfile } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

const STEP = 20;

export default function SearchPage() {
  const [prefecture, setPrefecture] = useState<Prefecture | null>(null);
  const [topic, setTopic] = useState<TopicId | null>(null);
  const [limit, setLimit] = useState(STEP);
  const [selected, setSelected] = useState<PublicProfile | null>(null);
  const [starting, setStarting] = useState(false);
  const { begin, error, clearError, adSheet } = useStartTalk();
  const { data } = useQuery((repo) => repo.searchMembers({ prefecture, topic, limit }), `${prefecture}-${topic}-${limit}`);

  const talk = async (member: PublicProfile) => {
    setStarting(true);
    await begin(() => getRepository().startTalkWith(member.id, topic ?? member.topics[0] ?? "chat"));
    setStarting(false);
  };

  return (
    <>
      <PageHeader title="相手をさがす" back="/topics" />
      <div className="flex-1 overflow-y-auto px-4 pt-1 pb-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="都道府県"><PrefectureSelect value={prefecture} emptyLabel="すべて" onChange={(value) => { setPrefecture(value); setLimit(STEP); }} /></Field>
          <Field label="趣味"><select className="field" value={topic ?? ""} onChange={(e) => { setTopic((e.target.value || null) as TopicId | null); setLimit(STEP); }}><option value="">すべて</option>{TOPIC_IDS.map((id) => <option key={id} value={id}>{TOPICS[id].label}</option>)}</select></Field>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-soft">連絡先の交換と、会う約束は禁止です。<QuotaNote kind="talks" /></p>
        {!data ? <Loading /> : data.total === 0 ? <p className="py-12 text-center text-sm text-ink-soft">合う人がいませんでした。<br />条件を変えてさがしてください。</p> : (
          <>
            <p className="mt-4 text-sm font-bold" role="status">{data.total}人</p>
            <ul className="divide-y divide-line">
              {data.rows.map((m) => (
                <li key={m.id}>
                  <button type="button" data-testid="member" onClick={() => { clearError(); setSelected(m); }} className="flex w-full items-center gap-3 py-3.5 text-left">
                    <Avatar id={m.avatar} photo={m.photo} className="size-12" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2"><span className="truncate font-bold">{m.nickname}</span>{m.prefecture && <span className="shrink-0 text-xs text-ink-soft">{m.prefecture}</span>}</span>
                      {m.bio && <span className="mt-0.5 block truncate text-sm">{m.bio}</span>}
                      <span className="mt-0.5 block truncate text-xs text-ink-soft">{m.topics.map((t) => TOPICS[t].label).join("、")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {data.rows.length < data.total && <Button variant="secondary" className="mt-3 w-full" onClick={() => setLimit(limit + STEP)}>もっと見る</Button>}
          </>
        )}
      </div>
      {selected && !adSheet && (
        <Sheet title={selected.nickname} onClose={() => setSelected(null)}>
          <ProfileDetail profile={selected} />
          <div className="mt-5"><LimitError>{error}</LimitError><Button className="mt-2 w-full" disabled={starting} onClick={() => talk(selected)}>{starting ? "つないでいます…" : "この人と話す"}</Button></div>
        </Sheet>
      )}
      {adSheet}
    </>
  );
}
