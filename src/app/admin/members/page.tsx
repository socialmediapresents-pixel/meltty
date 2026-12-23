"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { Button, Loading } from "@/components/ui";
import { count } from "@/lib/ads";
import { TOPICS } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { formatDate } from "@/lib/date";
import type { MemberStatus } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

export default function AdminMembers() {
  const [query, setQuery] = useState({ text: "", status: "all" as MemberStatus | "all", page: 0 });
  const { data } = useQuery((repo) => repo.listMembers(query), JSON.stringify(query));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <h1 className="text-xl font-bold">会員</h1>
      <div className="flex gap-2">
        <input className="field min-w-0 flex-1" type="search" aria-label="会員をさがす" placeholder="名前・話題・ID" value={query.text} onChange={(e) => setQuery({ ...query, text: e.target.value, page: 0 })} />
        <select className="field w-32 shrink-0" aria-label="状態" value={query.status} onChange={(e) => setQuery({ ...query, status: e.target.value as MemberStatus | "all", page: 0 })}><option value="all">すべて</option><option value="active">利用中</option><option value="suspended">停止中</option></select>
      </div>
      {!data ? <Loading /> : (
        <>
          <p className="text-sm text-ink-soft">{count(data.total)}人</p>
          <ul className="divide-y divide-line rounded-2xl bg-white px-4">
            {data.rows.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="member-row">
                <Avatar id={m.avatar} photo={m.photo} className="size-11" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{m.nickname}{m.isDemoAccount && <span className="ml-2 rounded bg-lilac px-1.5 py-0.5 text-[11px] font-normal">ログイン可</span>}{m.status === "suspended" && <span className="ml-2 rounded bg-[#fdeeed] px-1.5 py-0.5 text-[11px] font-normal text-[#8f1d17]">停止中</span>}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{m.topics.map((t) => TOPICS[t].label).join("・") || "話題未登録"}／<span className="inline-block">{formatDate(m.createdAt)}登録</span>{m.reportCount > 0 && `・通報${m.reportCount}件`}</p>
                </div>
                <Button variant="secondary" compact className="min-w-16 shrink-0" onClick={() => getRepository().setMemberStatus(m.id, m.status === "active" ? "suspended" : "active")}>{m.status === "active" ? "停止" : "再開"}</Button>
                {m.pendingPhoto && (
                  <div className="flex basis-full items-center gap-3 rounded-2xl bg-blush p-3">
                    <Avatar id={m.avatar} photo={m.pendingPhoto} className="size-24" />
                    <div className="flex-1"><p className="text-xs leading-relaxed">写真の確認待ち。QRコード、連絡先、個人が分かるもの、性的な内容がないか見てください。</p><div className="mt-2 flex gap-2"><Button compact className="flex-1" onClick={() => getRepository().reviewPhoto(m.id, true)}>許可</Button><Button variant="secondary" compact className="flex-1" onClick={() => getRepository().reviewPhoto(m.id, false)}>写真を消す</Button></div></div>
                  </div>
                )}
                {m.photo && <Button variant="quiet" compact className="basis-full" onClick={() => getRepository().reviewPhoto(m.id, false)}>公開中の写真を消す</Button>}
              </li>
            ))}
            {data.rows.length === 0 && <li className="py-6 text-sm text-ink-soft">該当する会員はいません。</li>}
          </ul>
          <div className="flex items-center justify-between"><Button variant="secondary" disabled={query.page === 0} onClick={() => setQuery({ ...query, page: query.page - 1 })}>前へ</Button><span className="text-sm">{query.page + 1} / {pages}</span><Button variant="secondary" disabled={query.page + 1 >= pages} onClick={() => setQuery({ ...query, page: query.page + 1 })}>次へ</Button></div>
        </>
      )}
    </>
  );
}
