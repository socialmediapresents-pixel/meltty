"use client";

import { Avatar } from "@/components/avatar";
import { Button, Loading, PageHeader } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { useQuery } from "@/lib/use-query";

export default function BlockedPage() {
  const { data: blocked } = useQuery((repo) => repo.listBlocked());
  return (
    <>
      <PageHeader title="ブロックした人" back="/me" />
      {!blocked ? <Loading /> : (
        <div className="flex-1 overflow-y-auto px-4">
          {blocked.length === 0 && <p className="py-4 text-sm text-ink-soft">ブロックしている人はいません。</p>}
          <ul className="divide-y divide-line">
            {blocked.map((p) => <li key={p.id} className="flex items-center gap-3 py-3"><Avatar id={p.avatar} photo={p.photo} /><span className="flex-1 truncate">{p.nickname}</span><Button variant="secondary" compact onClick={() => getRepository().unblock(p.id)}>解除</Button></li>)}
          </ul>
        </div>
      )}
    </>
  );
}
