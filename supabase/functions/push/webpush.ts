/** Web Push の暗号化（RFC 8291）と送信者の署名（RFC 8292）。Deno と Node のどちらでも動く */

export interface Device { endpoint: string; p256dh: string; auth: string }
export interface VapidKeys { publicKey: string; privateKey: JsonWebKey }

type Bytes = Uint8Array<ArrayBuffer>;
const { subtle } = crypto;
const CURVE = { name: "ECDH", namedCurve: "P-256" };
const text = (value: string): Bytes => new TextEncoder().encode(value) as Bytes;

export const encode = (bytes: ArrayBuffer | Bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
export const decode = (value: string): Bytes =>
  Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

function join(...parts: Bytes[]): Bytes {
  const all = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const key = await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

export async function createVapidKeys(): Promise<VapidKeys> {
  const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
  return { publicKey: encode(await subtle.exportKey("raw", pair.publicKey)), privateKey: await subtle.exportKey("jwk", pair.privateKey) };
}

/** 相手の端末だけが開けるように暗号化する。Apple や Google も中身は読めない */
async function encrypt(payload: string, device: Device): Promise<Bytes> {
  const theirs = decode(device.p256dh);
  const pair = await subtle.generateKey(CURVE, true, ["deriveBits"]);
  const mine = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  const shared = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: await subtle.importKey("raw", theirs, CURVE, false, []) }, pair.privateKey, 256));
  const secret = await hkdf(decode(device.auth), shared, join(text("WebPush: info\0"), theirs, mine), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await subtle.importKey("raw", await hkdf(salt, secret, text("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, secret, text("Content-Encoding: nonce\0"), 12);
  const sealed = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv }, key, join(text(payload), new Uint8Array([2]))));
  // 先頭は、塩・1かたまりの大きさ（4096）・鍵の長さ（65）・こちらの鍵
  return join(salt, new Uint8Array([0, 0, 16, 0, 65]), mine, sealed);
}

async function sign(endpoint: string, subject: string, keys: VapidKeys): Promise<string> {
  const part = (value: object) => encode(text(JSON.stringify(value)));
  const token = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })}`;
  const key = await subtle.importKey("jwk", keys.privateKey, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return `vapid t=${token}.${encode(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, text(token)))}, k=${keys.publicKey}`;
}

export async function buildPush(device: Device, payload: object, subject: string, keys: VapidKeys): Promise<Request> {
  const [body, authorization] = await Promise.all([encrypt(JSON.stringify(payload), device), sign(device.endpoint, subject, keys)]);
  return new Request(device.endpoint, {
    method: "POST",
    redirect: "manual",
    headers: { Authorization: authorization, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" },
    body,
  });
}
