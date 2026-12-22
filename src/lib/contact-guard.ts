/**
 * 連絡先の交換を防ぐための判定。すべてを見抜けるわけではないので、通報と運営の確認を併用する。
 * 本番ではデータベース側（has_contact）でも同じ考え方で止める。
 * 古い Safari で動くよう、正規表現の後読みは使わない。
 */
const SEP = "[\\s\\-‐-―ー−().・_/]*";
const PHONE = new RegExp(`(^|[^0-9])(\\+?81|0)(${SEP}[0-9]){9,10}(?!${SEP}[0-9])`);
const URL_LIKE = /https?:\/\/|www\.|[a-z0-9-]{2,}\.(com|net|org|jp|me|io|gg|link|app|tv|co|info|page)([^a-z]|$)/;
const HANDLE = /@\s*[a-z0-9_.-]{3,}|(^|[^a-z])id\s*(は|:|=)\s*[a-z0-9_.-]{4,}/;
const SNS =
  "((^|[^a-z])(line|insta|instagram|kakao|kakaotalk|telegram|discord|twitter|tiktok|skype|whatsapp|snapchat)(?![a-z])|(^|[^ァ-ヶー])(ライン(?!ナップ)|インスタ|カカオトーク|テレグラム|ディスコード|ツイッター|ティックトック|スカイプ)|(^|[^ぁ-ん])らいん)";
const EXCHANGE = "(id(?![a-z])|教え|おしえ|交換|こうかん|追加|送|アカウント|垢|qr|つなが|繋が|検索)";
const SNS_CONTACT = new RegExp(`${SNS}.{0,10}${EXCHANGE}|${EXCHANGE}.{0,6}${SNS}`);
const ASKING = /(連絡先|電話番号|携帯番号|メアド|メールアドレス).{0,4}(交換|教え|送|知りたい)(?!ない|ません|られ|[はがも]?(禁止|だめ|ダメ|なし|できな|できま))/;

const normalize = (text: string) => text.normalize("NFKC").toLowerCase();
const KANJI = "〇一二三四五六七八九";
const toDigits = (text: string) => normalize(text).replace(/零/g, "0").replace(/[〇一二三四五六七八九]/g, (c) => String(KANJI.indexOf(c)));
const ONLY_DIGITS = new RegExp(`^${SEP}([0-9]${SEP})+$`);

/** 連絡先らしい内容があれば、その種類を返す */
export function findContact(text: string): string | null {
  const plain = normalize(text);
  if (PHONE.test(toDigits(text))) return "電話番号";
  if (URL_LIKE.test(plain)) return "URL";
  if (HANDLE.test(plain)) return "メールアドレスやID";
  if (SNS_CONTACT.test(plain)) return "SNSの連絡先";
  if (ASKING.test(plain)) return "連絡先の交換";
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
