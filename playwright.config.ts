import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
// どちらも Chromium で、画面サイズとタッチ操作を各端末に合わせる

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, locale: "ja-JP", timezoneId: "Asia/Tokyo" },
  projects: [
    { name: "iphone", use: { ...devices["iPhone 15"], browserName: "chromium" } },
    { name: "android", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: `npx next start -H 127.0.0.1 -p ${PORT}`, url: `http://127.0.0.1:${PORT}`, reuseExistingServer: false },
});
