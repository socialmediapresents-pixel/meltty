export const MIN_AGE = 18;
export const MAX_FILTER_AGE = 60;
export const MEMBER_GOAL = 1_000;
export const MEMBER_LONG_TERM_GOAL = 50_000;
export const MONTHLY_REVENUE_GOAL = 100_000;
export const SWIPES_PER_AD = 10;
export const MAX_PHOTOS = 6;
export const MAX_BIO = 300;
export const MAX_NICKNAME = 12;
export const MAX_MESSAGE = 500;
export const MAX_INTERESTS = 8;

/** 試作品の全アカウント共通。本物のパスワードは扱わない。 */
export const DEMO_PASSWORD = "demo1234";
export const DEMO_EMAIL_DOMAIN = "example.com";

export const REGIONS: Record<string, string[]> = {
  "北海道・東北": ["北海道", "青森県", "岩手県", "宮城県", "秋田県", "山形県", "福島県"],
  関東: ["東京都", "神奈川県", "埼玉県", "千葉県", "茨城県", "栃木県", "群馬県"],
  中部: ["新潟県", "富山県", "石川県", "福井県", "山梨県", "長野県", "岐阜県", "静岡県", "愛知県"],
  近畿: ["三重県", "滋賀県", "京都府", "大阪府", "兵庫県", "奈良県", "和歌山県"],
  中国: ["鳥取県", "島根県", "岡山県", "広島県", "山口県"],
  四国: ["徳島県", "香川県", "愛媛県", "高知県"],
  "九州・沖縄": ["福岡県", "佐賀県", "長崎県", "熊本県", "大分県", "宮崎県", "鹿児島県", "沖縄県"],
};
export const PREFECTURES = Object.values(REGIONS).flat();

export const INTERESTS = [
  "カフェ巡り", "旅行", "映画", "音楽", "料理", "読書", "カメラ", "キャンプ",
  "ランニング", "ヨガ", "美術館", "ゲーム", "ドライブ", "お酒", "犬", "猫",
  "温泉", "サウナ", "アニメ", "スポーツ観戦",
];

/** 検索条件の area を都道府県の一覧に展開する。null は全国。 */
export function prefecturesOf(area: string): string[] | null {
  if (!area) return null;
  if (area.startsWith("region:")) return REGIONS[area.slice(7)] ?? [];
  return [area];
}

export function areaLabel(area: string): string {
  if (!area) return "全国";
  return area.startsWith("region:") ? area.slice(7) : area;
}
