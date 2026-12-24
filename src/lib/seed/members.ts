import { AVATAR_IDS, PREFECTURES, TOPIC_IDS, type AvatarId, type Prefecture, type TopicId } from "../constants";
import { hash, seededRandom } from "../hash";

/** すべて架空の成人会員。実在の人物とは関係ありません。 */
export interface SeedMember {
  id: string;
  nickname: string;
  avatar: AvatarId;
  bio: string;
  topics: TopicId[];
  prefecture: Prefecture | null;
  createdAt: string;
}

export const SEED_MEMBER_COUNT = 640;

const NAMES = ["あめ", "こむぎ", "そら", "まめ", "ゆず", "しろ", "つむぎ", "ぽんず", "うみ", "もなか", "すず", "はる", "いと", "くるみ", "ねむ", "あお", "ごま", "つき", "むぎ", "れもん", "きなこ", "よる", "しずく", "だいふく", "あさ", "わかば", "みかん", "こはる", "おもち", "なぎ"];
const BIOS = ["のんびり返します。", "聞き役が得意です。", "寝る前に少しだけ話します。", "おすすめを教え合いたいです。", "休憩中によくいます。", "ゆるく話せたらうれしいです。", "好きなことの話になると長いです。", "はじめたばかりです。"];

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)] as T;
}

export function createSeedMembers(total = SEED_MEMBER_COUNT): SeedMember[] {
  return Array.from({ length: total }, (_, i) => {
    const random = seededRandom(`member-${i}`);
    const joined = new Date(Date.UTC(2026, 5, 1) + Math.floor(random() ** 0.7 * 200) * 86_400_000);
    return {
      id: `seed-${i}`,
      nickname: pick(NAMES, random),
      avatar: pick(AVATAR_IDS, random),
      bio: pick(BIOS, random),
      topics: [...TOPIC_IDS].sort((a, b) => hash(`${i}${a}`) - hash(`${i}${b}`)).slice(0, 2 + Math.floor(random() * 3)),
      // 任意の項目なので、5人に1人は選んでいないことにする
      prefecture: random() < 0.2 ? null : pick(PREFECTURES, random),
      createdAt: joined.toISOString(),
    };
  });
}
