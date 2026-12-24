import Image from "next/image";
import Link from "next/link";
import hero from "@/assets/hero.webp";
import { Avatar } from "@/components/avatar";
import { Screen, Wordmark, buttonClass } from "@/components/ui";

export default function Home() {
  return (
    <Screen>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div aria-hidden className="relative min-h-72 w-full flex-1">
          {/* 入口の認証が画像の変換処理を止めないよう、変換せずそのまま配信する */}
          <Image src={hero} alt="" fill unoptimized preload sizes="(max-width: 448px) 100vw, 448px" className="object-cover object-[50%_40%]" />
          <div className="absolute inset-0 bg-linear-to-br from-rose/12 to-violet/12" />
          <div className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-white to-transparent" />
          {/* 顔にかからないよう、1つ目は上、残りは胸より下に置く。背の低い画面では3つ目を出さない */}
          <div className="absolute inset-0 flex flex-col gap-2.5 px-4 pt-4 pb-5 text-sm max-[360px]:text-xs">
            <div className="mb-auto flex items-end gap-2"><Avatar id="cat" className="size-9" /><p className="rounded-3xl rounded-bl-md bg-white/95 px-4 py-2.5 shadow-card">最近、何か観ましたか？</p></div>
            <div className="flex flex-row-reverse items-end gap-2"><Avatar id="moon" className="size-9" /><p className="brand-gradient rounded-3xl rounded-br-md px-4 py-2.5 text-white shadow-card">昨日やっと、あの映画の続きを。</p></div>
            <div className="flex items-end gap-2 [@media(max-height:720px)]:hidden"><Avatar id="cat" className="size-9" /><p className="rounded-3xl rounded-bl-md bg-white/95 px-4 py-2.5 shadow-card">結末は、まだ内緒で。</p></div>
          </div>
        </div>
        <div className="px-6 text-center">
          <Wordmark className="text-7xl" />
          <h1 className="mt-3 font-display text-[25px] leading-snug font-bold">今日のことを、<br />だれかと少し話そう。</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">話題を選ぶだけの、1対1のおしゃべり。<br />性別は聞きません。連絡先の交換もありません。</p>
          <p className="mt-3 text-sm font-bold text-violet">最初の1か月は、全員プレミアムが無料</p>
          <div className="mt-3 space-y-3">
            <Link href="/signup" className={buttonClass("primary", "w-full")}>無料ではじめる</Link>
            <Link href="/login" className={buttonClass("secondary", "w-full")}>ログイン</Link>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-soft">18歳以上限定。出会い目的では使えません。<br />非公開の試作品で、会員と企業はすべて架空です。<br />写真はAIで作ったイメージです。<Link href="/legal" className="ml-1 inline-block underline">規約の下書き</Link></p>
        </div>
      </main>
    </Screen>
  );
}
