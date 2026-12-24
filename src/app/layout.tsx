import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Koiro", template: "%s | Koiro" },
  description: "掲示板と1対1のトークで話せる、無料のおしゃべりアプリ Koiro（非公開の試作品）",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Koiro", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      {/* 閲覧用のパスワードがかかった場所でも読めるように、認証つきで読ませる */}
      <head><link rel="manifest" href="/manifest.json" crossOrigin="use-credentials" /></head>
      <body>{children}</body>
    </html>
  );
}
