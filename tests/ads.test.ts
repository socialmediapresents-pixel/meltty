import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { revenueReport, sponsorFeeOn } from "@/lib/ads";
import { checkPreviewAccess } from "@/lib/preview-access";
import { proxy } from "@/proxy";
import { createSeedAds, createSeedStats } from "@/lib/seed/ads";
import type { Ad } from "@/lib/types";

const sponsor: Ad = {
  id: "s", placement: "sponsor", sponsor: "架空社", title: "", body: "", cta: "", icon: "gem", cpm: 0, cpc: 0,
  monthlyFee: 31_000, startDate: "2026-12-11", endDate: "2026-12-20", status: "active",
};

describe("広告収益", () => {
  it("スポンサー料を契約期間の日数だけ計上する", () => {
    expect(sponsorFeeOn(sponsor, "2026-12-10")).toBe(0);
    expect(sponsorFeeOn(sponsor, "2026-12-11")).toBe(1000);
    expect(revenueReport([sponsor], [], "2026-12", new Date("2026-12-15T00:00:00Z")).total).toBeCloseTo(5000);
    expect(revenueReport([sponsor], [], "2026-12", new Date("2026-12-15T00:00:00Z")).forecast).toBeCloseTo(10_000);
  });

  it("月末の見込みは、昨日までの1日平均で残りを補う", () => {
    const stats = Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, "0")}`, adId: "a", impressions: 1, clicks: 0, revenue: 100 }));
    const report = revenueReport([], stats, "2026-12", new Date("2026-12-11T03:00:00Z"));
    expect(report.total).toBe(1000);
    expect(report.forecast).toBeCloseTo(3100);
  });

  it("日付は日本時間で区切る", () => {
    const report = revenueReport([sponsor], [], "2026-12", new Date("2026-12-14T15:30:00Z"));
    expect(report.days.at(-1)?.date).toBe("2026-12-15");
  });

  it("別の月の実績を混ぜない", () => {
    const now = new Date("2026-12-21T03:00:00Z");
    const ads = createSeedAds(now);
    const stats = createSeedStats(ads, now);
    const december = revenueReport(ads, stats, "2026-12", now);
    expect(december.impressions).toBe(stats.filter((s) => s.date >= "2026-12-01").reduce((n, s) => n + s.impressions, 0));
  });
});

describe("公開防止", () => {
  it("本番のサイトだけを開き、試し用の版は閉じたままにする", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("PREVIEW_USER", "me");
    vi.stubEnv("PREVIEW_PASSWORD", "pass");
    const status = (environment: string | undefined) => {
      vi.stubEnv("VERCEL_ENV", environment);
      return proxy(new NextRequest("https://example.com/board")).status;
    };
    expect(["production", "preview", "development", undefined].map(status)).toEqual([200, 401, 401, 401]);
    vi.unstubAllEnvs();
  });
  const auth = `Basic ${btoa("me:pass")}`;
  it("外部サーバーでは、認証情報がなければ閉じる", () => {
    expect(checkPreviewAccess(null, { user: undefined, password: undefined, hosted: true })).toBe("locked");
    expect(checkPreviewAccess(null, { user: "me", password: undefined, hosted: false })).toBe("locked");
    expect(checkPreviewAccess(null, { user: undefined, password: undefined, hosted: false })).toBe("allow");
  });
  it("正しい認証情報だけを通す", () => {
    const config = { user: "me", password: "pass", hosted: true };
    expect(checkPreviewAccess(auth, config)).toBe("allow");
    expect(checkPreviewAccess(null, config)).toBe("denied");
    expect(checkPreviewAccess(`Basic ${btoa("me:wrong")}`, config)).toBe("denied");
    expect(checkPreviewAccess("Basic %%%", config)).toBe("denied");
  });
});
