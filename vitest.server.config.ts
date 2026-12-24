import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** 手元で動かした Supabase を相手にするテスト。先に supabase start が必要（README を参照） */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { env: { NEXT_PUBLIC_ADS: "on" }, include: ["tests-server/**/*.test.ts"], testTimeout: 20_000, hookTimeout: 40_000 },
});
