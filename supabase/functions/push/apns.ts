import { encode } from "./webpush.ts";

/** Apple の開発者ページで作る鍵（.p8 の中身）と、その番号 */
export interface ApnsKey { key: string; keyId: string; teamId: string }

/** アプリの番号。ios/ の設定と合わせる */
export const BUNDLE_ID = "com.koirotalk.app";
export const APNS_HOSTS = ["https://api.push.apple.com", "https://api.sandbox.push.apple.com"] as const;
/** Apple の証明は1時間で切れる。早めに作り直す */
export const JWT_LIFE_MS = 45 * 60_000;

export async function createApnsJwt({ key, keyId, teamId }: ApnsKey, now: number): Promise<string> {
  const part = (value: object) => encode(new TextEncoder().encode(JSON.stringify(value)) as Uint8Array<ArrayBuffer>);
  const der = Uint8Array.from(atob(key.replace(/-----[^-]+-----|\\n|\s/g, "")), (c) => c.charCodeAt(0));
  const signer = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const body = `${part({ alg: "ES256", kid: keyId })}.${part({ iss: teamId, iat: Math.floor(now / 1000) })}`;
  return `${body}.${encode(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signer, new TextEncoder().encode(body)))}`;
}

export const buildApns = (host: string, token: string, { message, path }: { message: string; path: string }, jwt: string) =>
  new Request(`${host}/3/device/${token}`, {
    method: "POST",
    headers: { authorization: `bearer ${jwt}`, "apns-topic": BUNDLE_ID, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 86_400) },
    body: JSON.stringify({ aps: { alert: { title: "Koiro", body: message }, sound: "default", "thread-id": path }, path }),
  });
