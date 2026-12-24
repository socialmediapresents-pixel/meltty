import { createClient } from "@supabase/supabase-js";
import { IS_DEMO } from "../constants";
import { LocalRepository, STORAGE_KEY } from "./local-repository";
import type { KoiroRepository } from "./repository";
import { SupabaseRepository } from "./supabase-repository";

let instance: KoiroRepository | null = null;

/** 画面から使う唯一の入口。IS_DEMO なら試作品（ブラウザ内保存）、そうでなければ本物のサーバーにつなぐ */
export function getRepository(): KoiroRepository {
  return (instance ??= IS_DEMO ? createLocal() : createServer());
}

function createLocal() {
  const local = new LocalRepository({ storage: window.localStorage });
  // 別タブでの操作（管理画面など）をすぐ反映する
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY || e.key === null) local.notify();
  });
  return local;
}

function createServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY を設定してください。");
  return new SupabaseRepository(createClient(url, key));
}

export * from "./repository";
