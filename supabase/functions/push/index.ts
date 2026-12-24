import { APNS_HOSTS, JWT_LIFE_MS, buildApns, createApnsJwt, type ApnsKey } from "./apns.ts";
import { buildPush, createVapidKeys, type Device, type VapidKeys } from "./webpush.ts";

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

/** 通知サービスに伝える、送り主の連絡先。個人のメールアドレスは入れない */
const SUBJECT = "https://koirotalk.com";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

interface Config { secret: string; public_key: string | null; private_key: JsonWebKey | null; apns_jwt: string | null; apns_jwt_at: string | null }

async function db<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`database ${method} ${response.status}`);
  return response.json();
}

const readConfig = async () => (await db<Config[]>("push_config?select=secret,public_key,private_key,apns_jwt,apns_jwt_at"))[0]!;

async function vapidKeys(config: Config): Promise<VapidKeys> {
  let current = config;
  if (!current.public_key) {
    const made = await createVapidKeys();
    // 同時に動いても、先に書いたほうの鍵だけが残る
    await db("push_config?public_key=is.null", "PATCH", { public_key: made.publicKey, private_key: made.privateKey });
    current = await readConfig();
  }
  return { publicKey: current.public_key!, privateKey: current.private_key! };
}

async function send(device: Device, payload: object, keys: VapidKeys): Promise<number> {
  try {
    const response = await fetch(await buildPush(device, payload, SUBJECT, keys), { signal: AbortSignal.timeout(10_000) });
    // 端末が通知をやめている。もう送らない
    if (response.status === 404 || response.status === 410) await db(`push_subscriptions?endpoint=eq.${encodeURIComponent(device.endpoint)}`, "DELETE");
    else if (!response.ok) console.error("push refused", new URL(device.endpoint).host, response.status, (await response.text()).slice(0, 200));
    return response.status;
  } catch (e) {
    console.error("push error", new URL(device.endpoint).host, e instanceof Error ? e.name : "unknown");
    return 0;
  }
}

/** Apple の鍵。開発者登録をして鍵を保存するまでは null で、アプリへの通知だけを送らない */
function apnsKey(): ApnsKey | null {
  const [secret, keyId, teamId] = ["APNS_KEY", "APNS_KEY_ID", "APNS_TEAM_ID"].map((name) => Deno.env.get(name)?.trim());
  return secret && keyId && teamId ? { key: secret, keyId, teamId } : null;
}

async function apnsJwt(config: Config, secret: ApnsKey): Promise<string> {
  const now = Date.now();
  if (config.apns_jwt && now - Date.parse(config.apns_jwt_at ?? "") < JWT_LIFE_MS) return config.apns_jwt;
  const made = await createApnsJwt(secret, now);
  await db("push_config?only_row=is.true", "PATCH", { apns_jwt: made, apns_jwt_at: new Date(now).toISOString() });
  return made;
}

async function sendToApp(token: string, payload: { message: string; path: string }, jwt: string): Promise<number> {
  try {
    for (const host of APNS_HOSTS) {
      const response = await fetch(buildApns(host, token, payload, jwt), { signal: AbortSignal.timeout(10_000) });
      if (response.ok) return response.status;
      const { reason = "" } = await response.json().catch(() => ({})) as { reason?: string };
      // 開発中のアプリの宛先は、テスト用の窓口でしか使えない
      if (reason === "BadDeviceToken" && host === APNS_HOSTS[0]) continue;
      if (response.status === 410 || reason === "BadDeviceToken") await db(`app_devices?token=eq.${token}`, "DELETE");
      else console.error("apns refused", response.status, reason);
      return response.status;
    }
  } catch (e) {
    console.error("apns error", e instanceof Error ? e.name : "unknown");
  }
  return 0;
}

async function sendToApps(config: Config, member: string, payload: { message: string; path: string }): Promise<number[]> {
  const secret = apnsKey();
  if (!secret) return [];
  const devices = await db<{ token: string }[]>(`app_devices?select=token&member_id=eq.${encodeURIComponent(member)}`);
  if (!devices.length) return [];
  const jwt = await apnsJwt(config, secret);
  return Promise.all(devices.map(({ token }) => sendToApp(token, payload, jwt)));
}

/** データベースからだけ呼ばれる。合言葉が違えば何もしない */
Deno.serve(async (request) => {
  const config = await readConfig();
  if (request.headers.get("x-push-secret") !== config.secret) return new Response(null, { status: 401 });
  const { member, message, path } = await request.json() as { member?: string; message?: string; path?: string };
  const keys = await vapidKeys(config);
  if (!member) return Response.json({ sent: [] });
  const devices = await db<Device[]>(`push_subscriptions?select=endpoint,p256dh,auth&member_id=eq.${encodeURIComponent(member)}`);
  const [sent, apps] = await Promise.all([
    Promise.all(devices.map((device) => send(device, { message, path }, keys))),
    // アプリへの通知の失敗で、ブラウザへの通知を止めない
    sendToApps(config, member, { message: message ?? "新しいお知らせがあります", path: path ?? "/" }).catch((e) => { console.error("apns failed", e instanceof Error ? e.name : "unknown"); return []; }),
  ]);
  return Response.json({ sent, apps });
});
