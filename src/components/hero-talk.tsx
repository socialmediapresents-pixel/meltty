import Image from "next/image";
import hero from "@/assets/hero.webp";
import { Avatar } from "./avatar";

/** 写真に会話の吹き出しを重ねた絵。飾りなので読み上げない */
export function HeroTalk({ className }: { className: string }) {
  return (
    <div aria-hidden className={`relative overflow-hidden ${className}`}>
      {/* 入口の認証が画像の変換処理を止めないよう、変換せずそのまま配信する */}
      <Image src={hero} alt="" fill unoptimized preload sizes="(max-width: 768px) 100vw, 560px" className="object-cover object-[50%_40%]" />
      <div className="absolute inset-0 bg-linear-to-br from-rose/12 to-violet/12" />
      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-linear-to-t from-white to-transparent" />
      {/* 顔にかからないよう、1つ目は上、残りは胸より下に置く。背の低い画面では3つ目を出さない */}
      <div className="absolute inset-0 flex flex-col gap-2.5 px-4 pt-4 pb-5 text-sm max-[360px]:text-xs">
        <div className="mb-auto flex items-end gap-2"><Avatar id="cat" className="size-9" /><p className="rounded-3xl rounded-bl-md bg-white/95 px-4 py-2.5 shadow-card">最近、何か観ましたか？</p></div>
        <div className="flex flex-row-reverse items-end gap-2"><Avatar id="moon" className="size-9" /><p className="brand-gradient rounded-3xl rounded-br-md px-4 py-2.5 text-white shadow-card">昨日やっと、あの映画の続きを。</p></div>
        <div className="flex items-end gap-2 [@media(max-height:720px)]:hidden"><Avatar id="cat" className="size-9" /><p className="rounded-3xl rounded-bl-md bg-white/95 px-4 py-2.5 shadow-card">結末は、まだ内緒で。</p></div>
      </div>
    </div>
  );
}
