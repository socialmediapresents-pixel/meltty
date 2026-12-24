import type { NextConfig } from "next";

/**
 * Vercel に置いた版だけを、東京の Supabase につなぐ。どちらの値も公開してよいもの（秘密の鍵は入れない）。
 * 手元と自動テストは試作品モードのまま。Vercel の環境変数に同じ名前の値があれば、そちらを使う。
 */
const hosted = {
  NEXT_PUBLIC_DATA_SOURCE: process.env.NEXT_PUBLIC_DATA_SOURCE || "supabase",
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || "https://nwoemceydohdvoakvpgl.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_mY4oMW-lQRpvpEvclrecag_OzjkrPAD",
};

async function siteHeaders() {
  return [
    {
      source: "/:path*",
      headers: [
        // 試作品なので検索エンジンに載せない
        { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ];
}

/** iPhone アプリの中に入れる版。画面を out/ に書き出す（npm run build:app） */
const app = process.env.NEXT_PUBLIC_APP === "ios";

const nextConfig: NextConfig = {
  env: process.env.VERCEL || (app && !process.env.APP_DEMO) ? hosted : {},
  ...(app ? { output: "export", images: { unoptimized: true } } : { headers: siteHeaders }),
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
