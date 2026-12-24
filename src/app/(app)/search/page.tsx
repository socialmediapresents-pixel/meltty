"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { MemberSheet } from "@/components/member-sheet";
import { PrefectureSelect } from "@/components/prefecture-select";
import { Button, Field, Loading, PageHeader } from "@/components/ui";
import { TOPICS, TOPIC_IDS, type Prefecture, type TopicId } from "@/lib/constants";
import type { PublicProfile } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

const STEP = 20;

export default function SearchPage() {
  const [prefecture, setPrefecture] = useState<Prefecture | null>(null);
  const [topic, setTopic] = useState<TopicId | null>(null);
  const [limit, setLimit] = useState(STEP);
  const [selected, setSelected] = useState<PublicProfile | null>(null);
  const { data } = useQuery((repo) => repo.searchMembers({ prefecture, topic, limit }), `${prefecture}-${topic}-${limit}`);

  return (
    <>
      <PageHeader title="さがす" />
      <div className="flex-1 overflow-y-auto px-4 pt-1 pb-5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="都道府県"><PrefectureSelect value={prefecture} emptyLabel="すべて" onChange={(value) => { setPrefecture(value); setLimit(STEP); }} /></Field>
          <Field label="趣味"><select className="field" value={topic ?? ""} onChange={(e) => { setTopic((e.target.value || null) as TopicId | null); setLimit(STEP); }}><option value="">すべて</option>{TOPIC_IDS.map((id) => <option key={id} value={id}>{TOPICS[id].label}</option>)}</select></Field>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-ink-soft">趣味の合う人に、トークを申し込めます。連絡先の交換と、会う約束は禁止です。</p>
        {!data ? <Loading /> : data.total === 0 ? <p className="py-12 text-center text-sm text-ink-soft">合う人がいませんでした。<br />条件を変えてさがしてください。</p> : (
          <>
            <p className="mt-4 text-sm font-bold" role="status">{data.total}人{data.more && "以上"}</p>
            <ul className="divide-y divide-line">
              {data.rows.map((m) => (
                <li key={m.id}>
                  <button type="button" data-testid="member" onClick={() => setSelected(m)} className="flex w-full items-center gap-3 py-3.5 text-left">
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
            {(data.more || data.rows.length < data.total) && <Button variant="secondary" className="mt-3 w-full" onClick={() => setLimit(limit + STEP)}>もっと見る</Button>}
          </>
        )}
      </div>
      {selected && <MemberSheet profile={selected} topic={topic} onClose={() => setSelected(null)} />}
    </>
  );
}
