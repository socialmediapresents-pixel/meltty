import { buildPush, createVapidKeys, type Device, type VapidKeys } from "./webpush.ts";

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void };

/** 通知サービスに伝える、送り主の連絡先。個人のメールアドレスは入れない */
const SUBJECT = "https://meltty.vercel.app";
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

interface Config { secret: string; public_key: string | null; private_key: JsonWebKey | null }

async function db<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`database ${method} ${response.status}`);
  return response.json();
}

const readConfig = async () => (await db<Config[]>("push_config?select=secret,public_key,private_key"))[0]!;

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

/** データベースからだけ呼ばれる。合言葉が違えば何もしない */
Deno.serve(async (request) => {
  const config = await readConfig();
  if (request.headers.get("x-push-secret") !== config.secret) return new Response(null, { status: 401 });
  const { member, message, path } = await request.json() as { member?: string; message?: string; path?: string };
  const keys = await vapidKeys(config);
  if (!member) return Response.json({ sent: [] });
  const devices = await db<Device[]>(`push_subscriptions?select=endpoint,p256dh,auth&member_id=eq.${encodeURIComponent(member)}`);
  return Response.json({ sent: await Promise.all(devices.map((device) => send(device, { message, path }, keys))) });
});
