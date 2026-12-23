import type { Metadata } from "next";
import Link from "next/link";
import { Screen, Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "規約の下書き" };

const SECTIONS = [
  ["利用できる方", "18歳以上の方に限ります。登録時に全員の年齢を確認します。性別は聞きません。"],
  ["料金", "すべての機能を無料で利用できます。運営費は広告収入でまかないます。"],
  ["出会い目的の禁止", "Koiroは、選んだ話題について文字で話すためのアプリです。交際や面会を目的とした利用、会う約束、その誘いを禁止します。"],
  ["連絡先の交換の禁止", "異性との連絡先の交換を禁止します。同性でも同じです。LINEなどのSNSのID、電話番号、メールアドレス、URLを、送ること、聞き出すこと、別の言葉に言いかえて伝えることが対象です。"],
  ["禁止用語", "「LINE」「ライン」「インスタ」「連絡先」「電話番号」「メアド」など、連絡先の交換につながる言葉は、メッセージにもプロフィールにも使えません。入っている場合は自動で送信を止めます。違反をくり返した場合は利用を停止します。"],
  ["アイコンの写真", "写真は任意です。QRコードや連絡先が写ったもの、許可なくほかの人を写したもの、性的・暴力的なものは使えません。運営が確認し、許可した写真だけをほかの会員に表示します。"],
  ["そのほかの禁止事項", "金銭の要求、勧誘や営業、なりすまし、性的・暴力的な内容、18歳未満の方の利用、ほかの会員への嫌がらせ。違反が確認された場合は利用を停止します。"],
  ["扱う情報", "試作品では、入力内容をこのブラウザの中だけに保存し、外部に送信しません。本番で扱う情報の種類・目的・保存期間は、公開前に確定して記載します。"],
  ["広告", "広告には「広告」または「PR」と表示します。広告主に会員個人の情報は渡しません。"],
  ["退会", "マイページからいつでも退会できます。プロフィールとトークは削除されます。"],
];

export default function LegalPage() {
  return (
    <Screen>
      <main className="flex-1 overflow-y-auto px-6 py-8">
        <Link href="/" aria-label="Koiro トップへ"><Wordmark /></Link>
        <h1 className="mt-6 text-xl font-bold">利用規約・プライバシーポリシー（下書き）</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">画面の動きを確かめるための仮の文章です。公開前に、弁護士など専門家の確認を受けて差し替えてください。</p>
        {SECTIONS.map(([title, body]) => <section key={title} className="mt-6"><h2 className="font-bold">{title}</h2><p className="mt-1.5 text-sm leading-relaxed">{body}</p></section>)}
      </main>
    </Screen>
  );
}
