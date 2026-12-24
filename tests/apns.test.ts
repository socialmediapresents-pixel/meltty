import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { expect, test, vi } from "vitest";
import { APNS_HOSTS, BUNDLE_ID, buildApns, createApnsJwt } from "../supabase/functions/push/apns";
import capacitor from "../capacitor.config";

test("Apple に見せる証明は、保存した鍵で正しく署名される", async () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  // 管理画面に貼ると改行が \n の文字になることがある
  for (const key of [pem, pem.replaceAll("\n", "\\n")]) {
    const [head, body, signature] = (await createApnsJwt({ key, keyId: "KEY123", teamId: "TEAM45" }, 1_800_000_000_500)).split(".") as [string, string, string];
    const read = (part: string) => JSON.parse(Buffer.from(part, "base64url").toString());
    expect(read(head)).toEqual({ alg: "ES256", kid: "KEY123" });
    expect(read(body)).toEqual({ iss: "TEAM45", iat: 1_800_000_000 });
    expect(verify("sha256", Buffer.from(`${head}.${body}`), { key: createPublicKey(publicKey.export({ type: "spki", format: "pem" })), dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
  }
});

test("アプリへの通知は、アプリの番号と開く場所を付けて送る", async () => {
  const request = buildApns(APNS_HOSTS[0], "ab12", { message: "みづきさんからメッセージが届きました", path: "/chat/1" }, "JWT");
  expect(request.url).toBe("https://api.push.apple.com/3/device/ab12");
  expect(request.headers.get("authorization")).toBe("bearer JWT");
  expect(request.headers.get("apns-topic")).toBe(BUNDLE_ID);
  expect(capacitor.appId).toBe(BUNDLE_ID);
  expect(await request.json()).toMatchObject({ aps: { alert: { body: "みづきさんからメッセージが届きました" } }, path: "/chat/1" });
});

test("通知で届いた住所は、知っている画面だけを、その版の形で開く", async () => {
  const web = await import("@/lib/paths");
  expect(web.toLocalPath("/chat/abc-1")).toBe("/chat/abc-1");
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_APP", "ios");
  const app = await import("@/lib/paths");
  expect(app.toLocalPath("/chat/abc-1")).toBe("/chat/view?id=abc-1");
  expect(app.toLocalPath("/talks")).toBe("/talks");
  for (const bad of ["https://example.com", "//example.com", "/admin", "/chat/../admin", null, 3]) expect(app.toLocalPath(bad)).toBeNull();
  vi.unstubAllEnvs();
});
