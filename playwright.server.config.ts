import { defineConfig, devices } from "@playwright/test";

/** 手元の Supabase につないだ画面のテスト。NEXT_PUBLIC_DATA_SOURCE=supabase でビルドした後に動かす（README を参照） */
export default defineConfig({
  testDir: "e2e-server",
  reporter: "list",
  use: { ...devices["iPhone 15"], browserName: "chromium", baseURL: "http://127.0.0.1:3100", locale: "ja-JP", timezoneId: "Asia/Tokyo" },
  webServer: { command: "npx next start -H 127.0.0.1 -p 3100", url: "http://127.0.0.1:3100", reuseExistingServer: false },
});
