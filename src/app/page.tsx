import Image from "next/image";
import Link from "next/link";
import { Heart } from "lucide-react";
import hero from "@/assets/hero.webp";
import { Screen, Wordmark, buttonClass } from "@/components/ui";

export default function Home() {
  return (
    <Screen>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="relative min-h-60 w-full flex-1">
          {/* 入口の認証が画像の変換処理を止めないよう、変換せずそのまま配信する */}
          <Image src={hero} alt="" fill unoptimized preload sizes="(max-width: 448px) 100vw, 448px" className="object-cover object-[50%_35%]" />
          <div aria-hidden className="absolute inset-0 bg-linear-to-br from-rose/12 to-violet/12" />
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-white to-transparent" />
          <p aria-hidden className="absolute top-4 right-4 flex items-center gap-2 rounded-full bg-white/95 py-1.5 pr-4 pl-2 text-[13px] font-bold shadow-card">
            <span className="brand-gradient grid size-6 place-items-center rounded-full text-white"><Heart className="size-3.5 fill-current" /></span>マッチングしました
          </p>
        </div>
        <div className="px-6 text-center">
          <Wordmark className="text-7xl" />
          <h1 className="mt-3 font-display text-[25px] leading-snug font-bold">ふたりだけの、<br />恋の色を見つけよう。</h1>
          <p className="mt-2 text-sm text-balance text-ink-soft">いいねも、チャットも。男女とも、ずっと無料。</p>
          <div className="mt-5 space-y-3">
            <Link href="/signup" className={buttonClass("primary", "w-full")}>無料ではじめる</Link>
            <Link href="/login" className={buttonClass("secondary", "w-full")}>ログイン</Link>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-soft">18歳以上の方だけが利用できます。<br />非公開の試作品で、会員と企業はすべて架空です。<br />写真はAIで作ったイメージです。<Link href="/legal" className="ml-1 inline-block underline">規約の下書き</Link></p>
        </div>
      </main>
    </Screen>
  );
}
