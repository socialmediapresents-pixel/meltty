import { TOPIC_IDS, type TopicId } from "../constants";
import type { Post, Thread } from "../types";

/** [話題, 題名, 本文, 作った時刻（何分前か）, 返信] 内容はすべて架空 */
const THREADS: [TopicId, string, string, number, string[]][] = [
  ["food", "今日の晩ごはんを報告するスレ", "作った人も買ってきた人も、気軽にどうぞ。", 2880, ["豚汁とおにぎりです。", "お惣菜のコロッケ。半額でした。", "鍋の残りでうどんにしました。", "豚汁いいですね。まねします。", "カレー3日目です。"]],
  ["movie", "何度も観てしまう映画を教えてください", "結末を書くときは、先に「結末あり」と書いてください。", 1500, ["雨の日に観る静かな映画が好きです。", "子どものころに観たアニメ映画を、毎年観ています。", "字幕と吹き替えで2回楽しみます。"]],
  ["pet", "うちの子のへんな寝相", "文章だけで伝えてみましょう。", 700, ["猫が液体のように箱に入っています。", "犬がいつも仰向けです。", "ハムスターが給水器の下で寝ていました。", "文章だけでも伝わります。"]],
  ["chat", "眠れない人の雑談部屋", "ゆるく、ひとことだけでもどうぞ。", 320, ["ホットミルクを飲んでいます。", "明日は休みなので夜ふかしです。"]],
  ["game", "積んでいるゲームの数を発表", "いちばん多い人が優勝です。", 4300, ["12本です。", "数えるのをやめました。", "昨日また1本増えました。"]],
  ["work", "今日の「よくやった」を書く場所", "小さいことほど歓迎です。", 95, ["朝、二度寝しませんでした。"]],
  ["book", "電車で読むのにちょうどいい本", "短編だとうれしいです。", 6000, ["短編集を1駅1話で読んでいます。", "エッセイもおすすめです。"]],
  ["music", "朝に聴く曲の選び方", "目が覚める派ですか、ゆっくり派ですか。", 45, []],
];

export function createSeedBoard(now: Date): { threads: Thread[]; posts: Post[] } {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();
  const posts: Post[] = [];
  const threads = THREADS.map(([topic, title, body, age, replies], i): Thread => {
    const id = `thread-${i + 1}`;
    replies.forEach((text, n) => posts.push({ id: `post-${i + 1}-${n + 1}`, threadId: id, authorId: `seed-${100 + i * TOPIC_IDS.length + n}`, body: text, photo: null, photoApproved: false, at: at(Math.round((age * (replies.length - n)) / (replies.length + 1))) }));
    return { id, topic, title, body, photo: null, photoApproved: false, authorId: `seed-${60 + i}`, createdAt: at(age), favoritedBy: [] };
  });
  return { threads, posts };
}
