import { LocalRepository, STORAGE_KEY } from "./local-repository";
import type { MeetlyRepository } from "./repository";

let instance: MeetlyRepository | null = null;

/** 画面から使う唯一の入口。Supabase 版を作ったらここで切り替える。 */
export function getRepository(): MeetlyRepository {
  if (instance) return instance;
  const source = process.env.NEXT_PUBLIC_DATA_SOURCE || "demo";
  if (source !== "demo") {
    throw new Error(`NEXT_PUBLIC_DATA_SOURCE="${source}" は未実装です。試作品では demo を指定してください。`);
  }
  const local = new LocalRepository({ storage: window.localStorage });
  // 別タブでの操作（管理画面など）をすぐ反映する
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY || e.key === null) local.notify();
  });
  return (instance = local);
}

export * from "./repository";
