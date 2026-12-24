export const MIN_AGE = 18;
export const MEMBER_GOAL = 1_000;
export const MEMBER_LONG_TERM_GOAL = 50_000;
export const MONTHLY_REVENUE_GOAL = 100_000;
export const TALKS_PER_AD = 3;
export const MAX_BIO = 60;
export const MAX_NICKNAME = 12;
export const MAX_MESSAGE = 500;
export const MAX_TOPICS = 5;
export const MAX_THREAD_TITLE = 40;
export const MAX_THREADS_PER_DAY = 5;
/** 無料プランの1日の上限。プレミアムは無制限 */
export const FREE_TALKS_PER_DAY = 3;
export const FREE_PHOTOS_PER_DAY = 3;
/** 月額（円・税込） */
export const PREMIUM_PRICE = 980;

/** 試作品の全アカウント共通。本物のパスワードは扱わない。 */
export const DEMO_PASSWORD = "demo1234";
export const DEMO_EMAIL_DOMAIN = "example.com";

/** 話題。相手は人ではなく話題で決まる。opener と replies は架空会員の自動返信に使う */
export const TOPICS = {
  chat: { label: "雑談", opener: "こんにちは。今日はどんな一日でしたか？", replies: ["なるほど、そういう日もありますよね。", "私は洗濯物がよく乾いて、それだけで満足でした。"] },
  movie: { label: "映画・ドラマ", opener: "こんにちは。最近、何か観ましたか？", replies: ["それは気になっていました。どの場面がよかったですか？", "私は同じ作品を何度も観てしまうタイプです。"] },
  music: { label: "音楽", opener: "こんにちは。今日は何を聴きましたか？", replies: ["いいですね。どんなときに聴きますか？", "私は歌詞より先に、リズムが気になります。"] },
  food: { label: "ごはん", opener: "こんにちは。今日のごはんは何でしたか？", replies: ["おいしそうですね。自分で作りましたか？", "私は昨日、カレーを作りすぎました。"] },
  game: { label: "ゲーム", opener: "こんにちは。いま遊んでいるゲームはありますか？", replies: ["難しいところはどこでしたか？", "私は寄り道ばかりで、なかなか話が進みません。"] },
  book: { label: "本・マンガ", opener: "こんにちは。最近、何か読みましたか？", replies: ["どんなお話ですか？　結末は内緒でお願いします。", "私は積んでいる本がまた増えました。"] },
  pet: { label: "ペット", opener: "こんにちは。動物は好きですか？", replies: ["かわいいですね。名前の由来も聞きたいです。", "うちの猫は、キーボードの上が好きです。"] },
  travel: { label: "旅の思い出", opener: "こんにちは。印象に残っている旅はありますか？", replies: ["いい景色だったんでしょうね。", "私は旅先のスーパーを見るのが好きです。"] },
  sports: { label: "スポーツ", opener: "こんにちは。観るのとするの、どちらが好きですか？", replies: ["それは盛り上がりますね。", "私は応援専門です。"] },
  work: { label: "仕事・勉強", opener: "こんにちは。今日もおつかれさまです。", replies: ["それは大変でしたね。", "休憩の取り方、何かコツはありますか？"] },
} as const;
export type TopicId = keyof typeof TOPICS;
export const TOPIC_IDS = Object.keys(TOPICS) as TopicId[];
export const isTopic = (value: string): value is TopicId => Object.hasOwn(TOPICS, value);

/** プロフィールに使うアイコン。写真が確認待ちの間もこれを表示する */
export const AVATARS = {
  cat: "ねこ", dog: "いぬ", bird: "とり", fish: "さかな", rabbit: "うさぎ", squirrel: "りす", turtle: "かめ", snail: "かたつむり",
  flower: "はな", leaf: "はっぱ", clover: "クローバー", moon: "つき", sun: "たいよう", cloud: "くも", cookie: "クッキー", coffee: "コーヒー",
} as const;
export type AvatarId = keyof typeof AVATARS;
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[];
