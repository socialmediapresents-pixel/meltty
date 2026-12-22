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

type Featured = Pick<SeedMember, "nickname" | "birthdate" | "prefecture" | "job" | "bio" | "interests"> & { photo: string };

/** AI で作った写真を持つ会員。写真に合わせて内容を書いている。偶数番が女性、奇数番が男性。 */
const FEATURED: Record<number, Featured> = {
  2: { photo: "female-2", nickname: "はるか", birthdate: "1997-05-18", prefecture: "東京都", job: "保育士", interests: ["ヨガ", "カフェ巡り", "犬"], bio: "晴れた日は公園をのんびり散歩しています。一緒に歩きながら、たわいない話ができる人だとうれしいです。" },
  4: { photo: "female-4", nickname: "なな", birthdate: "1998-07-22", prefecture: "神奈川県", job: "看護師", interests: ["ドライブ", "旅行", "音楽"], bio: "海が好きで、休みが合えばすぐ出かけます。ドライブで流す曲を教え合いたいです。" },
  6: { photo: "female-5", nickname: "ほのか", birthdate: "1995-04-09", prefecture: "兵庫県", job: "カフェ店員", interests: ["料理", "カメラ", "猫"], bio: "部屋に花を飾るのが毎週の楽しみです。おいしいごはんを一緒に作れる人に会えたらうれしいです。" },
  8: { photo: "female-6", nickname: "れいな", birthdate: "1994-11-03", prefecture: "大阪府", job: "編集者", interests: ["映画", "お酒", "美術館"], bio: "仕事帰りに映画を観て、感想を話しながら一杯飲む時間が好きです。" },
  12: { photo: "female-3", nickname: "すみれ", birthdate: "1996-02-14", prefecture: "兵庫県", job: "教員", interests: ["読書", "カフェ巡り", "温泉"], bio: "本屋さんに入るとなかなか出てこられません。おすすめの一冊があれば、ぜひ教えてください。" },
  1: { photo: "male-2", nickname: "まさと", birthdate: "1982-06-25", prefecture: "東京都", job: "建築士", interests: ["お酒", "旅行", "美術館"], bio: "古い建物とホテルを巡るのが好きです。落ち着いて話せる店で、ゆっくり過ごせたらと思います。" },
  3: { photo: "male-3", nickname: "てつや", birthdate: "1974-03-30", prefecture: "兵庫県", job: "会社員", interests: ["お酒", "音楽", "ドライブ"], bio: "行きつけのバーでジャズを聴くのが週末の楽しみです。肩の力を抜いて話せる関係が理想です。" },
  5: { photo: "male-5", nickname: "けい", birthdate: "1993-08-12", prefecture: "福岡県", job: "デザイナー", interests: ["カフェ巡り", "カメラ", "映画"], bio: "カフェで過ごす時間が好きです。コーヒーの好みを聞かせてください。" },
  7: { photo: "male-6", nickname: "ひろき", birthdate: "1972-10-05", prefecture: "大阪府", job: "営業職", interests: ["旅行", "温泉", "ランニング"], bio: "朝の街を走るのが日課です。季節ごとに、近場の温泉へ一緒に出かけられたらうれしいです。" },
  13: { photo: "male-4", nickname: "なおき", birthdate: "1984-01-17", prefecture: "京都府", job: "研究職", interests: ["読書", "美術館", "猫"], bio: "休日は書斎で本を読むか、美術館にいます。静かな時間も楽しめる人だとうれしいです。" },
};

export const hasAiPhoto = (m: { photos: string[] }) => m.photos[0]?.startsWith("demo:photo:") ?? false;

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
    const member: SeedMember = {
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
    const featured = FEATURED[i];
    if (!featured) return member;
    const { photo, ...profile } = featured;
    return { ...member, ...profile, photos: [`demo:photo:${photo}`, ...member.photos.slice(1)] };
  });
}
