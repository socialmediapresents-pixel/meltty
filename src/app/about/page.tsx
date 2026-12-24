import type { Metadata } from "next";
import Link from "next/link";
import { HeroTalk } from "@/components/hero-talk";
import { OfficialBadge } from "@/components/official";
import { TopicIcon } from "@/components/topic-icon";
import { Wordmark, buttonClass } from "@/components/ui";
import { FREE_PHOTOS_PER_DAY, FREE_TALKS_PER_DAY, MEMBER_GOAL, OFFICIAL_SNS, PREMIUM_PRICE, TOPICS, TOPIC_IDS } from "@/lib/constants";
import { TALK_TIME } from "@/lib/daily";

export const metadata: Metadata = { title: "もうすぐはじまります" };

const goal = MEMBER_GOAL.toLocaleString("ja-JP");
const PROMISES = [
  ["性別は聞きません", "登録でも、プロフィールでも聞きません。性別や年齢で相手をさがすこともできません。"],
  ["連絡先は送れません", "電話番号やLINEのIDなどを見つけると、自動で送信を止めます。お話はアプリの中だけです。"],
  ["困ったら、すぐに離れられます", "トークはいつでも終えられます。通報とブロックも、トークの画面からできます。"],
  ["違反した人は凍結します", "出会い目的の利用や、ビジネスなどの勧誘が確認された場合、アカウントを永久に凍結します。"],
];

/** 公開前のお知らせページ。名前やメールアドレスは集めない */
export default function AboutPage() {
  return (
    <main className="bg-white pb-[env(safe-area-inset-bottom)]">
      <section className="mx-auto max-w-5xl md:grid md:grid-cols-2 md:items-center md:gap-12 md:px-8 md:py-14">
        <HeroTalk className="h-96 w-full md:order-2 md:h-[30rem] md:rounded-3xl" />
        <div className="px-6 pt-2 text-center md:px-0 md:text-left">
          <Wordmark className="text-7xl" />
          <h1 className="mt-4 font-display text-[28px] leading-snug font-bold md:text-4xl md:leading-snug">今日のことを、<br />だれかと少し話そう。</h1>
          <p className="mt-4 leading-relaxed text-ink-soft">話題を選んで、知らない人と1対1で話す。<br />文字だけの、おしゃべりアプリです。</p>
          <p className="mt-5 text-lg font-bold">もうすぐはじまります</p>
        </div>
      </section>

      <section className="mt-12 bg-lilac py-12 md:mt-0">
        <div className="mx-auto max-w-5xl px-6 md:grid md:grid-cols-2 md:items-center md:gap-12 md:px-8">
          <h2 className="text-center font-bold md:text-left"><span className="block text-lg">会員<span className="brand-gradient mx-1 bg-clip-text text-6xl tracking-tight text-transparent tabular-nums">{goal}</span>人になるまで</span><span className="mt-2 block text-2xl">全員、プレミアム無料</span></h2>
          <div className="mt-6 space-y-2 text-sm leading-relaxed md:mt-0">
            <p>新しいトークも、掲示板の写真も、回数を気にせず使えます。申し込みや、カードの登録はいりません。</p>
            <p>{goal}人になった後も、登録から1か月は無料です。その後は無料プラン（新しいトーク1日{FREE_TALKS_PER_DAY}人、写真1日{FREE_PHOTOS_PER_DAY}枚まで）に戻ります。自動で料金がかかることはなく、無制限で続けたい方だけ、月額{PREMIUM_PRICE}円（税込）で申し込めます。</p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-6 md:px-8">
        <section className="py-14">
          <h2 className="text-2xl font-bold">はじめ方は、話題を選ぶだけ</h2>
          <p className="mt-2 leading-relaxed text-ink-soft">同じ話題が好きな人と、1対1でつながります。</p>
          <ul className="mt-6 flex flex-wrap gap-2.5">{TOPIC_IDS.map((id) => <li key={id} className="flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-sm font-bold"><span className="text-violet"><TopicIcon topic={id} className="size-5" /></span>{TOPICS[id].label}</li>)}</ul>
        </section>

        <section className="grid gap-10 border-t border-line py-14 md:grid-cols-2 md:gap-12">
          <div>
            <h2 className="text-2xl font-bold">みんなで書く掲示板</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">運営が毎日ひとつ、お題を出します。ひとことだけでも大丈夫です。</p>
            <div className="mt-5 rounded-2xl bg-lilac p-5"><p className="flex items-center gap-2 text-xs font-bold text-violet"><OfficialBadge />お題の例</p><p className="mt-2 text-lg font-bold">目玉焼きには何をかける？</p></div>
          </div>
          <div>
            <h2 className="text-2xl font-bold">毎晩{TALK_TIME.start}時は、トークタイム</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">ひとりで待つ時間を減らすために、集まる時間を決めました。</p>
            <div className="brand-gradient mt-5 rounded-2xl p-5 text-white"><p className="text-xs font-bold">毎日</p><p className="mt-2 text-lg font-bold tabular-nums">{TALK_TIME.start}:00 〜 {TALK_TIME.end}:00</p></div>
          </div>
        </section>

        <section className="border-t border-line py-14">
          <h2 className="text-2xl font-bold">安心して話すための約束</h2>
          <dl className="mt-6 grid gap-x-12 gap-y-7 md:grid-cols-2">{PROMISES.map(([title, body]) => <div key={title}><dt className="font-bold">{title}</dt><dd className="mt-1.5 text-sm leading-relaxed text-ink-soft">{body}</dd></div>)}</dl>
        </section>

        <section className="border-t border-line py-14 text-center">
          <h2 className="text-2xl font-bold">はじまる日は、公式SNSでお知らせします</h2>
          {OFFICIAL_SNS.length > 0
            ? <div className="mx-auto mt-6 flex max-w-sm flex-col gap-3">{OFFICIAL_SNS.map(({ name, url }) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" className={buttonClass("primary")}>{name}で見る</a>)}</div>
            : <p className="mt-3 text-ink-soft">公式SNSは準備中です。</p>}
          <p className="mt-5 text-xs leading-relaxed text-ink-soft">このページでは、名前やメールアドレスを集めていません。</p>
        </section>
      </div>

      <footer className="border-t border-line px-6 py-8 text-center text-xs leading-relaxed text-ink-soft">
        <p>18歳以上の方だけが利用できます。出会い目的では使えません。<br />アプリの中に広告が表示されます。写真はAIで作ったイメージです。</p>
        <p className="mt-2"><Link href="/legal" className="inline-flex min-h-11 items-center underline">利用規約（下書き）</Link></p>
      </footer>
    </main>
  );
}
