import Link from "next/link";
import { Photo } from "@/components/photo";
import { Screen, Wordmark, buttonClass } from "@/components/ui";

export default function Home() {
  return (
    <Screen>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pt-8 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <Wordmark className="text-5xl" />
        <div aria-hidden className="relative mx-auto my-6 min-h-56 w-full max-w-80 flex-1">
          <div className="absolute inset-y-6 left-0 w-[46%] -rotate-8 overflow-hidden rounded-3xl shadow-card"><Photo src="demo:portrait:male:look-6" /></div>
          <div className="absolute inset-y-6 right-0 w-[46%] rotate-8 overflow-hidden rounded-3xl shadow-card"><Photo src="demo:portrait:female:look-7" /></div>
          <div className="absolute inset-y-0 left-1/2 w-[56%] -translate-x-1/2 overflow-hidden rounded-3xl shadow-card ring-4 ring-white"><Photo src="demo:portrait:female:look-0" /></div>
        </div>
        <h1 className="text-[28px] leading-snug font-bold">いいねも、チャットも。<br />男女とも、ずっと無料。</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">気になる人は右へ、そうでなければ左へ。お互いにいいねすると、チャットを始められます。</p>
        <div className="mt-5 space-y-3">
          <Link href="/signup" className={buttonClass("primary", "w-full")}>無料ではじめる</Link>
          <Link href="/login" className={buttonClass("secondary", "w-full")}>ログイン</Link>
        </div>
        <p className="mt-4 text-center text-xs leading-relaxed text-ink-soft">18歳以上の方だけが利用できます。<br />非公開の試作品です。登場する会員と企業はすべて架空です。<Link href="/legal" className="ml-1 underline">規約の下書き</Link></p>
      </main>
    </Screen>
  );
}
