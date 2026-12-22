import { INTERESTS } from "../constants";
import { hash, seededRandom } from "../hash";
import type { Gender } from "../types";

/** すべて架空の成人会員。実在の人物とは関係ありません。 */
export interface SeedMember {
  id: string;
  nickname: string;
  gender: Gender;
  birthdate: string;
  prefecture: string;
  job: string;
  bio: string;
  interests: string[];
  photos: string[];
  createdAt: string;
}

export const SEED_MEMBER_COUNT = 640;

const NAMES: Record<Gender, string[]> = {
  female: ["あおい", "ゆい", "さくら", "みお", "ひなた", "りん", "はるか", "なな", "まい", "かえで", "ことね", "しおり", "ちひろ", "あかり", "みさき", "えみ", "れいな", "すみれ", "ほのか", "あや", "ゆき", "まな", "のぞみ", "かほ"],
  male: ["はると", "そうた", "ゆうと", "れん", "だいち", "たくみ", "けんた", "しょう", "りく", "かいと", "こうき", "なおき", "ゆうま", "しゅん", "あきら", "たいが", "まさと", "ひろき", "りょう", "けい", "いつき", "そら", "てつや", "じゅん"],
};
const JOBS = ["会社員", "看護師", "デザイナー", "エンジニア", "公務員", "美容師", "保育士", "営業職", "カフェ店員", "研究職", "教員", "パティシエ", "フォトグラファー", "薬剤師", "建築士", "編集者"];
const AREAS = ["東京都", "東京都", "東京都", "東京都", "神奈川県", "神奈川県", "大阪府", "大阪府", "愛知県", "埼玉県", "千葉県", "兵庫県", "福岡県", "福岡県", "北海道", "京都府", "広島県", "宮城県", "静岡県", "沖縄県", "長野県", "石川県", "岡山県", "熊本県", "香川県"];
const OPENINGS = ["はじめまして。プロフィールを見てくれてありがとうございます。", "のんびり話せる人と出会えたらうれしいです。", "友達のすすめで始めてみました。", "仕事が落ち着いたので、新しい出会いを探しています。"];
const CLOSINGS = ["まずはメッセージから、気軽にお話ししましょう。", "おすすめのお店があればぜひ教えてください。", "お互いのペースを大切にできる関係が理想です。", "笑いのツボが合う人だとうれしいです。"];
const SCENES = ["sea", "mountain", "cafe", "city", "flower", "night"];

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)] as T;
}

export function createSeedMembers(total = SEED_MEMBER_COUNT): SeedMember[] {
  return Array.from({ length: total }, (_, i) => {
    const random = seededRandom(`member-${i}`);
    const gender: Gender = i % 2 === 0 ? "female" : "male";
    // 1978〜2004年生まれ。全員が20歳以上になる。
    const year = 2004 - Math.floor(random() ** 1.6 * 27);
    const month = String(1 + Math.floor(random() * 12)).padStart(2, "0");
    const day = String(1 + Math.floor(random() * 28)).padStart(2, "0");
    const interests = [...INTERESTS].sort((a, b) => hash(`${i}${a}`) - hash(`${i}${b}`)).slice(0, 3 + Math.floor(random() * 3));
    const joined = new Date(Date.UTC(2026, 5, 1) + Math.floor(random() ** 0.7 * 200) * 86_400_000);
    return {
      id: `seed-${i}`,
      nickname: pick(NAMES[gender], random),
      gender,
      birthdate: `${year}-${month}-${day}`,
      prefecture: pick(AREAS, random),
      job: pick(JOBS, random),
      bio: `${pick(OPENINGS, random)}休日は${interests[0]}や${interests[1]}を楽しんでいます。${pick(CLOSINGS, random)}`,
      interests,
      photos: [`demo:portrait:${gender}:${i}:${2026 - year}`, `demo:scene:${pick(SCENES, random)}:${i}`, `demo:scene:${pick(SCENES, random)}:${i + 1}`],
      createdAt: joined.toISOString(),
    };
  });
}
