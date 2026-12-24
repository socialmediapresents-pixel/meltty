import type { TopicId } from "./constants";
import type { PublicProfile, Thread } from "./types";

/** 運営の投稿者。会員ではないので、トークの相手やさがす画面には出ない */
export const OFFICIAL: PublicProfile = { id: "official", nickname: "Koiro運営", avatar: "sun", photo: null, bio: "", topics: [], prefecture: null };

const PROMPTS: [TopicId, string][] = [
  ["chat", "今日いちばん笑ったことは？"], ["food", "最後の晩ごはんに選ぶなら、何にする？"], ["movie", "人にすすめて喜ばれた映画は？"], ["music", "元気を出したい朝に聴く曲は？"],
  ["game", "いちばん長く遊んだゲームは？"], ["book", "何度も読み返した本やマンガは？"], ["pet", "動物に言われてみたいひとことは？"], ["travel", "旅先で食べた、忘れられない味は？"],
  ["sports", "観ていて思わず声が出た試合は？"], ["work", "集中したいとき、最初にすることは？"], ["chat", "最近買ってよかった小さなものは？"], ["food", "おにぎりの具、ひとつだけ選ぶなら？"],
  ["movie", "続きが気になって夜ふかしした作品は？"], ["music", "歌詞を全部おぼえている曲は？"], ["game", "思い出のゲーム音楽は？"], ["book", "表紙で選んで当たりだった一冊は？"],
  ["pet", "もし一日だけ動物になれるなら？"], ["travel", "かばんに必ず入れるものは？"], ["sports", "学生のころ、体育で好きだった種目は？"], ["work", "今日の自分をほめるなら、どこ？"],
  ["chat", "子どものころの、今思うとふしぎな遊びは？"], ["food", "目玉焼きには何をかける？"], ["chat", "休みの日、最初にすることは？"], ["food", "コンビニでつい買うものは？"],
  ["music", "カラオケの1曲目は？"], ["movie", "好きな悪役は？"], ["book", "登場人物と友だちになれるなら、だれ？"], ["chat", "この季節でいちばん好きなところは？"],
];

export const dailyId = (day: string) => `daily-${day}`;

/** その日のお題。日付が同じなら同じ内容になる */
export function dailyThread(day: string): Thread {
  const [topic, title] = PROMPTS[Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000) % PROMPTS.length] as [TopicId, string];
  return {
    id: dailyId(day), topic, title, body: "今日のお題です。ひとことだけでも、気軽に書いてください。",
    photo: null, photoApproved: false, authorId: OFFICIAL.id, createdAt: new Date(`${day}T00:00:00+09:00`).toISOString(), favoritedBy: [],
  };
}

export const TALK_TIME = { start: 21, end: 22 };

/** 日本時間で、今日のトークタイムの前・最中・後のどれか */
export function talkTime(now: Date): "before" | "now" | "after" {
  const hour = new Date(now.getTime() + 9 * 3_600_000).getUTCHours();
  return hour < TALK_TIME.start ? "before" : hour < TALK_TIME.end ? "now" : "after";
}
