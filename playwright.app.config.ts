import { defineConfig, devices } from "@playwright/test";

/** iPhone アプリに入れる画面の確認。先に npm run build:app:demo で out/ を作っておく */
export default defineConfig({
  testDir: "e2e-app",
  use: { ...devices["iPhone 13"], defaultBrowserType: "chromium", baseURL: "http://127.0.0.1:3300" },
  webServer: { command: "node scripts/serve-app.mjs 3300", url: "http://127.0.0.1:3300", reuseExistingServer: false },
});
