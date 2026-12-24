import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL = "http://127.0.0.1:54321", SUPABASE_SECRET_KEY = "" } = process.env;
const run = Date.now().toString(36);
const TOKEN = "AB".repeat(26) + Array.from(run, (c) => c.charCodeAt(0).toString(16)).join("").slice(0, 12).padEnd(12, "0");

/** iPhone 側の部品だけを代役にする。手元のサーバーにつないで作った out/ のときだけ動かす（README を参照） */
test("アプリで通知をオンにでき、押すとそのトークが開き、ログアウトすると外れる", async ({ page }) => {
  test.skip(!SUPABASE_SECRET_KEY || !/127\.0\.0\.1|localhost/.test(SUPABASE_URL), "手元のサーバーだけで動かす");
  const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const email = `app-${run}@example.com`;
  const { data } = await admin.auth.admin.createUser({ email, password: "koiro-test-password", email_confirm: true, user_metadata: { nickname: "アプリ", invite_code: "koiro-local" } });
  const id = data.user!.id;
  await admin.from("accounts").update({ birthdate: "1990-01-01", age_verified_at: new Date().toISOString() }).eq("id", id);
  expect((await admin.from("profiles").insert({ id, nickname: "アプリ", avatar: "cat" })).error).toBeNull();
  const devices = async () => (await admin.from("app_devices").select("token").eq("member_id", id)).data?.map((d) => d.token);

  await page.addInitScript((token) => {
    const listeners: Record<string, ((data: unknown) => void)[]> = {};
    const permission = () => ({ receive: localStorage.getItem("fake-allowed") ? "granted" : "prompt" });
    const answers: Record<string, () => unknown> = {
      checkPermissions: permission,
      requestPermissions: () => { localStorage.setItem("fake-allowed", "1"); return permission(); },
      register: () => { setTimeout(() => listeners.registration?.forEach((f) => f({ value: token })), 50); },
      unregister: () => undefined, removeListener: () => undefined,
    };
    const method = (name: string, rtype: string) => ({ name, rtype });
    Object.assign(window, {
      webkit: { messageHandlers: { bridge: { postMessage: () => undefined } } },
      fire: (name: string, value: unknown) => listeners[name]?.forEach((f) => f(value)),
      Capacitor: {
        PluginHeaders: [{ name: "PushNotifications", methods: [...Object.keys(answers).map((n) => method(n, "promise")), method("addListener", "callback")] }],
        nativePromise: async (_: string, name: string) => answers[name]!(),
        nativeCallback: (_: string, name: string, options: { eventName: string }, callback: (data: unknown) => void) => {
          if (name === "addListener") (listeners[options.eventName] ??= []).push(callback);
          return Promise.resolve(String(Math.random()));
        },
      },
    });
  }, TOKEN);
  await page.goto("/");
  await page.getByRole("link", { name: "ログイン" }).click();
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード", { exact: true }).fill("koiro-test-password");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/board$/);
  await page.getByRole("link", { name: "マイページ" }).click();
  await page.getByRole("link", { name: "お知らせ通知" }).click();
  await page.getByRole("button", { name: "通知をオンにする" }).click();
  await expect(page.getByRole("button", { name: "通知をオフにする" })).toBeVisible();
  expect(await devices()).toEqual([TOKEN.toLowerCase()]);

  const tap = (path: string) => page.evaluate((to) => (window as unknown as { fire(n: string, v: unknown): void }).fire("pushNotificationActionPerformed", { actionId: "tap", notification: { data: { path: to } } }), path);
  await tap("https://example.com");
  await tap("/chat/00000000-0000-4000-8000-000000000001");
  await expect(page).toHaveURL(/\/chat\/view\?id=00000000-0000-4000-8000-000000000001$/);
  await page.getByRole("link", { name: "トーク一覧へ" }).click();

  await page.getByRole("link", { name: "マイページ" }).click();
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await devices()).toEqual([]);
  await admin.auth.admin.deleteUser(id);
});
