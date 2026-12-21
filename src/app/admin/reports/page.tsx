"use client";

import { Button, Loading } from "@/components/ui";
import { getRepository } from "@/lib/data";
import { formatDate, formatTime } from "@/lib/date";
import { REPORT_REASONS } from "@/lib/types";
import { useQuery } from "@/lib/use-query";

const STATUS = { open: "未対応", suspended: "利用停止にしました", dismissed: "問題なしとしました" };

export default function AdminReports() {
  const { data: reports } = useQuery((repo) => repo.listReports());
  if (!reports) return <Loading />;
  return (
    <>
      <h1 className="text-xl font-bold">通報</h1>
      {reports.length === 0 && <p className="text-sm text-ink-soft">通報はありません。</p>}
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {reports.map((r) => (
          <li key={r.id} className={`rounded-2xl bg-white p-5 ${r.status === "open" ? "" : "text-ink-soft"}`} data-testid="report">
            <p className="flex justify-between gap-2 text-xs text-ink-soft"><span>{STATUS[r.status]}</span><time>{formatDate(r.at)} {formatTime(r.at)}</time></p>
            <h2 className="mt-1.5 font-bold">{REPORT_REASONS[r.reason]}</h2>
            <p className="mt-1 text-sm">対象：{r.targetName}（{r.targetId}）／ 通報者：{r.reporterName}</p>
            {r.detail && <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{r.detail}</p>}
            {r.status === "open" && <div className="mt-4 flex gap-2"><Button variant="danger" compact className="flex-1" onClick={() => getRepository().resolveReport(r.id, "suspended")}>利用停止にする</Button><Button variant="secondary" compact className="flex-1" onClick={() => getRepository().resolveReport(r.id, "dismissed")}>問題なし</Button></div>}
          </li>
        ))}
      </ul>
    </>
  );
}
