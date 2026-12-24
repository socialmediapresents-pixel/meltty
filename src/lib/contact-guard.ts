/**
 * 連絡先の交換を防ぐための判定。すべてを見抜けるわけではないので、通報と運営の確認を併用する。
 * 本番ではデータベース側（has_contact）でも同じ考え方で止める。
 * 古い Safari で動くよう、正規表現の後読みは使わない。
 */
const SEP = "[\\s\\-‐-―ー−().・_/]*";
const PHONE = new RegExp(`(^|[^0-9])(\\+?81|0)(${SEP}[0-9]){9,10}(?!${SEP}[0-9])`);
const URL_LIKE = /https?:\/\/|www\.|[a-z0-9-]{2,}\.(com|net|org|jp|me|io|gg|link|app|tv|co|info|page)([^a-z]|$)/;
const HANDLE = /@\s*[a-z0-9_.-]{3,}|(^|[^a-z])id\s*(は|:|=)\s*[a-z0-9_.-]{4,}/;
/** 前後の文に関係なく、入っているだけで送れない言葉。「オンライン」「合格ライン」などは通す */
const BANNED = new RegExp([
  "連\\s*絡\\s*先|電話番号|携帯番号|けーばん|メアド|メールアドレス|カカオトーク|カカトーク",
  "(^|[^a-z])(l[\\s._-]*i[\\s._-]*n[\\s._-]*e|insta|instagram|kakao|kakaotalk|telegram|discord|twitter|tiktok|skype|whatsapp|snapchat)(?![a-z])",
  "(^|[^ァ-ヶー格界準低岸産])(ライン(?!ナップ)|インスタ(?!ント)|テレグラム|ディスコード|ツイッター|ティックトック|スカイプ)",
  "(^|[^ぁ-ん]|[のはでも])らいん",
  "(^|[^a-z])(id|アカウント|垢)(を|の)?(交換|教え)",
].join("|"));

/** 飾り文字を普通の文字に直し、下線などの重ね記号を取り除く */
const normalize = (text: string) => text.normalize("NFKC").replace(/[\u0300-\u036f\u20d0-\u20ff]/g, "").toLowerCase();

const SOLICIT = /(彼氏|彼女|恋人|セフレ).{0,4}(募集|ほしい|欲しい|なって)|セフレ|(パパ|ママ)活|援交|ワンナイト|出会い(目的|募集|希望|を?(探|求))|出会いたい|(会える|会いたい)人|マッチング|個チャ|(^|[^a-z])(jk|jc)(?![a-z])|女子高生|(高校生|中学生|小学生|未成年)(です|だけど|でも)/;

/** 掲示板で、交際や会う相手の募集か、18歳未満と分かる投稿か */
export const isSolicitation = (text: string) => SOLICIT.test(normalize(text));
const KANJI = "〇一二三四五六七八九";
const toDigits = (text: string) => normalize(text).replace(/零/g, "0").replace(/[〇一二三四五六七八九]/g, (c) => String(KANJI.indexOf(c)));
const ONLY_DIGITS = new RegExp(`^${SEP}([0-9]${SEP})+$`);

/** 連絡先らしい内容があれば、その種類を返す */
export function findContact(text: string): string | null {
  const plain = normalize(text);
  if (PHONE.test(toDigits(text))) return "電話番号";
  if (URL_LIKE.test(plain)) return "URL";
  if (HANDLE.test(plain)) return "メールアドレスやID";
  if (BANNED.test(plain)) return "禁止用語";
  return null;
}

/** 番号を数回に分けて送る場合も止める。recent は自分の直前の発言（古い順） */
export function findSplitPhone(recent: string[], text: string): string | null {
  let joined = toDigits(text);
  if (!ONLY_DIGITS.test(joined)) return null;
  for (const previous of [...recent].reverse()) {
    const digits = toDigits(previous);
    if (!ONLY_DIGITS.test(digits)) break;
    joined = `${digits}-${joined}`;
    if (PHONE.test(joined)) return "電話番号";
  }
  return null;
}
