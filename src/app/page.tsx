import Link from "next/link";
import { HeroTalk } from "@/components/hero-talk";
import { Screen, Wordmark, buttonClass } from "@/components/ui";

export default function Home() {
  return (
    <Screen>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <HeroTalk className="min-h-72 w-full flex-1" />
        <div className="px-6 text-center">
          <Wordmark className="text-7xl" />
          <h1 className="mt-3 font-display text-[25px] leading-snug font-bold">今日のことを、<br />だれかと少し話そう。</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">話題を選ぶだけの、1対1のおしゃべり。<br />性別は聞きません。連絡先の交換もありません。</p>
          <p className="mt-3 text-sm font-bold text-violet">会員1,000人になるまで、全員プレミアム無料</p>
          <div className="mt-3 space-y-3">
            <Link href="/signup" className={buttonClass("primary", "w-full")}>無料ではじめる</Link>
            <Link href="/login" className={buttonClass("secondary", "w-full")}>ログイン</Link>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-soft">18歳以上限定。出会い目的では使えません。<br />非公開の試作品で、会員と企業はすべて架空です。<br />写真はAIで作ったイメージです。<br /><Link href="/about" className="inline-block underline">お知らせページ</Link><Link href="/legal" className="ml-4 inline-block underline">規約の下書き</Link></p>
        </div>
      </main>
    </Screen>
  );
}
