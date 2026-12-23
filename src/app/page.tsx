import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Screen, Wordmark, buttonClass } from "@/components/ui";

export default function Home() {
  return (
    <Screen>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div aria-hidden className="flex min-h-64 flex-1 flex-col justify-center gap-4 bg-linear-to-b from-blush via-lilac to-white px-5 py-6">
          <div className="flex items-end gap-2.5"><Avatar id="cat" /><p className="rounded-3xl rounded-bl-md bg-white px-5 py-3 shadow-card">最近、何か観ましたか？</p></div>
          <div className="flex flex-row-reverse items-end gap-2.5"><Avatar id="moon" /><p className="brand-gradient rounded-3xl rounded-br-md px-5 py-3 text-white shadow-card">昨日やっと、あの映画の続きを。</p></div>
          <div className="flex items-end gap-2.5"><Avatar id="cat" /><p className="rounded-3xl rounded-bl-md bg-white px-5 py-3 shadow-card">結末は、まだ内緒で。</p></div>
        </div>
        <div className="px-6 text-center">
          <Wordmark className="text-7xl" />
          <h1 className="mt-3 font-display text-[25px] leading-snug font-bold">今日のことを、<br />だれかと少し話そう。</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">話題を選ぶだけの、1対1のおしゃべり。<br />性別は聞きません。連絡先の交換もありません。</p>
          <div className="mt-5 space-y-3">
            <Link href="/signup" className={buttonClass("primary", "w-full")}>無料ではじめる</Link>
            <Link href="/login" className={buttonClass("secondary", "w-full")}>ログイン</Link>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-soft">18歳以上限定。出会い目的では使えません。<br />非公開の試作品で、会員と企業はすべて架空です。<Link href="/legal" className="ml-1 inline-block underline">規約の下書き</Link></p>
        </div>
      </main>
    </Screen>
  );
}
