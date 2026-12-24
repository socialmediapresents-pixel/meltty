import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.koirotalk.app",
  appName: "Koiro",
  webDir: "out",
  ios: { contentInset: "never", backgroundColor: "#ffffff" },
  // アプリを見ている間は、画面の中の新着の印で分かるので、通知の帯は出さない
  plugins: { PushNotifications: { presentationOptions: [] } },
};

export default config;
