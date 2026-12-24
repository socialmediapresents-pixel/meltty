import type { Metadata } from "next";
import Link from "next/link";
import { Screen, Wordmark } from "@/components/ui";
import { IS_DEMO } from "@/lib/constants";
import { PRIVACY, TERMS, type LegalBlock, type LegalDocument } from "@/lib/legal";

export const metadata: Metadata = { title: "利用規約・プライバシーポリシー（下書き）" };

function Block({ block }: { block: LegalBlock }) {
  if (block.kind === "text") return <p>{block.text}</p>;
  if (block.kind === "bullets") return <ul className="list-disc space-y-1 pl-5">{block.items.map((item) => <li key={item}>{item}</li>)}</ul>;
  if (block.kind === "steps") return (
    <ol className="list-decimal space-y-2 pl-5">
      {block.items.map((item) => <li key={item.text}>{item.text}{item.sub && <ul className="mt-1 list-disc space-y-1 pl-5">{item.sub.map((s) => <li key={s}>{s}</li>)}</ul>}</li>)}
    </ol>
  );
  // スマホでは横に長い表が読みにくいので、1行を1つのまとまりにする
  return (
    <ul className="divide-y divide-line border-y border-line">
      {block.rows.map((row) => (
        <li key={row[0]} className="py-3">
          <p className="font-bold">{row[0]}</p>
          <dl className="mt-1 space-y-0.5">{row.slice(1).map((cell, i) => <div key={block.head[i + 1]} className="flex gap-3"><dt className="w-24 shrink-0 text-ink-soft">{block.head[i + 1]}</dt><dd>{cell}</dd></div>)}</dl>
        </li>
      ))}
    </ul>
  );
}

function Document({ id, title, doc }: { id: string; title: string; doc: LegalDocument }) {
  return (
    <article id={id} className="mt-10 scroll-mt-4 text-sm leading-relaxed">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="mt-2">{doc.lead}</p>
      {doc.sections.map((section) => <section key={section.title} className="mt-6"><h3 className="text-base font-bold">{section.title}</h3><div className="mt-2 space-y-3">{section.blocks.map((block, i) => <Block key={i} block={block} />)}</div></section>)}
    </article>
  );
}

export default function LegalPage() {
  return (
    <Screen>
      <main className="flex-1 overflow-y-auto px-6 py-8">
        <Link href="/" aria-label="Koiro トップへ"><Wordmark /></Link>
        <h1 className="mt-6 text-xl font-bold">利用規約・プライバシーポリシー（下書き）</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">弁護士の確認を受ける前の下書きです。【 】は、まだ決まっていないところです。</p>
        {IS_DEMO && <p className="mt-2 text-sm leading-relaxed text-ink-soft">試作品では、入力内容をこのブラウザの中だけに保存し、外部に送信しません。</p>}
        <nav aria-label="目次" className="mt-4 flex flex-wrap gap-x-6 text-sm text-violet underline">
          <a href="#terms" className="inline-flex min-h-11 items-center">利用規約</a>
          <a href="#privacy" className="inline-flex min-h-11 items-center">プライバシーポリシー</a>
          <Link href="/contact" className="inline-flex min-h-11 items-center">お問い合わせ</Link>
        </nav>
        <Document id="terms" title="利用規約" doc={TERMS} />
        <Document id="privacy" title="プライバシーポリシー" doc={PRIVACY} />
      </main>
    </Screen>
  );
}
