import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, verify } from "node:crypto";
import { expect, it } from "vitest";
import { buildPush, createVapidKeys } from "../supabase/functions/push/webpush.ts";

it("通知は、宛先の端末の鍵でだけ開けて、送り主の署名が確かめられる", async () => {
  const phone = createECDH("prime256v1");
  const publicKey = phone.generateKeys();
  const auth = randomBytes(16);
  const keys = await createVapidKeys();
  const payload = { message: "ゆうきさんからメッセージが届きました", path: "/chat/1" };
  const request = await buildPush({ endpoint: "https://web.push.apple.com/abc", p256dh: publicKey.toString("base64url"), auth: auth.toString("base64url") }, payload, "https://example.com", keys);

  // 端末側の手順（RFC 8291）を、送る側とは別の部品でなぞる
  const body = Buffer.from(await request.arrayBuffer());
  expect(body.readUInt32BE(16)).toBe(4096);
  const [salt, sender, sealed] = [body.subarray(0, 16), body.subarray(21, 86), body.subarray(86)];
  const secret = Buffer.from(hkdfSync("sha256", phone.computeSecret(sender), auth, Buffer.concat([Buffer.from("WebPush: info\0"), publicKey, sender]), 32));
  const part = (name: string, size: number) => Buffer.from(hkdfSync("sha256", secret, salt, `Content-Encoding: ${name}\0`, size));
  const open = createDecipheriv("aes-128-gcm", part("aes128gcm", 16), part("nonce", 12));
  open.setAuthTag(sealed.subarray(-16));
  const plain = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
  expect(plain.at(-1)).toBe(2);
  expect(JSON.parse(plain.subarray(0, -1).toString())).toEqual(payload);

  const [, token, k] = request.headers.get("Authorization")!.match(/^vapid t=(.+), k=(.+)$/)!;
  expect(k).toBe(keys.publicKey);
  const [head, claims, signature] = token!.split(".") as [string, string, string];
  expect(JSON.parse(Buffer.from(claims, "base64url").toString())).toMatchObject({ aud: "https://web.push.apple.com", sub: "https://example.com" });
  const { kty, crv, x, y } = keys.privateKey;
  const key = createPublicKey({ key: { kty, crv, x, y }, format: "jwk" });
  expect(verify("sha256", Buffer.from(`${head}.${claims}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
});
