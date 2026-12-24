import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL = "http://127.0.0.1:54321", SUPABASE_SECRET_KEY = "" } = process.env;
// 通知の許可は、簡易版ではなく通常版の Chromium でしか試せない
test.use({ channel: "chromium" });
const run = Date.now().toString(36);

/** テスト用のブラウザは本物の通知サービスにつながらないので、登録だけを代役にする。受け取りと表示は本物の部品で確かめる */
test("通知をオンにでき、受け取ると表示され、ログアウトすると外れる", async ({ page, context }) => {
  test.skip(!/127\.0\.0\.1|localhost/.test(SUPABASE_URL), "手元のサーバーだけで動かす");
  const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const email = `push-${run}@example.com`;
  const { data } = await admin.auth.admin.createUser({ email, password: "koiro-test-password", email_confirm: true, user_metadata: { nickname: "つうち", invite_code: "koiro-local" } });
  const id = data.user!.id;
  await admin.from("accounts").update({ birthdate: "1990-01-01", age_verified_at: new Date().toISOString() }).eq("id", id);
  expect((await admin.from("profiles").insert({ id, nickname: "つうち", avatar: "cat" })).error).toBeNull();
  const devices = async () => (await admin.from("push_subscriptions").select("endpoint").eq("member_id", id)).data?.length;

  await context.grantPermissions(["notifications"]);
  await page.addInitScript((endpoint) => {
    const fake = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } }), unsubscribe: async () => { localStorage.removeItem("fake-push"); return true; } };
    PushManager.prototype.getSubscription = async () => (localStorage.getItem("fake-push") ? fake : null) as PushSubscription | null;
    PushManager.prototype.subscribe = async () => { localStorage.setItem("fake-push", "1"); return fake as unknown as PushSubscription; };
  }, `https://fcm.googleapis.com/fcm/send/ui-${run}`);
  await page.goto("/login");
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード", { exact: true }).fill("koiro-test-password");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/board/);
  await page.getByRole("link", { name: "トーク", exact: true }).click();
  await page.getByRole("link", { name: "通知をオンにする" }).click();
  await page.getByRole("button", { name: "通知をオンにする" }).click();
  await expect(page.getByRole("button", { name: "通知をオフにする" })).toBeVisible();
  expect(await devices()).toBe(1);
  await page.goto("/talks");
  await expect(page.getByText("いま続いているトークはありません。")).toBeVisible();
  await expect(page.getByRole("link", { name: "通知をオンにする" })).toHaveCount(0);
  await page.goto("/me/notifications");

  // 端末に通知が届いたのと同じことを起こす
  const cdp = await context.newCDPSession(page);
  const registered = new Promise<string>((done) => cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { if (registrations[0]) done(registrations[0].registrationId); }));
  await cdp.send("ServiceWorker.enable");
  const registrationId = await registered;
  const deliver = (body: object) => cdp.send("ServiceWorker.deliverPushMessage", { origin: "http://127.0.0.1:3100", registrationId, data: JSON.stringify(body) });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.tag]).sort());
  await deliver({ message: "ゆうきさんからメッセージが届きました", path: "/chat/1" });
  await expect.poll(shown).toEqual([["Koiro", "ゆうきさんからメッセージが届きました", "/chat/1"]]);
  await deliver({ message: "いま見ている画面のお知らせ", path: "/me/notifications" });
  await deliver({ message: "外のサイトへは移動しない", path: "//example.com" });
  await expect.poll(shown).toEqual([["Koiro", "ゆうきさんからメッセージが届きました", "/chat/1"], ["Koiro", "外のサイトへは移動しない", "/"]].sort());

  await page.goto("/me");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await devices()).toBe(0);

  // オンにしていた端末は、ログインし直すと自動で戻る。管理者は管理画面で受け取る
  await admin.from("accounts").update({ role: "admin" }).eq("id", id).throwOnError();
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード", { exact: true }).fill("koiro-test-password");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect.poll(devices).toBe(1);
  await expect(page.getByRole("link", { name: "通知をオンにする" })).toHaveCount(0);
  await page.getByRole("link", { name: "通知", exact: true }).click();
  await expect(page.getByText("新しい通報が届いた")).toBeVisible();
  await page.getByRole("button", { name: "通知をオフにする" }).click();
  await expect(page.getByRole("button", { name: "通知をオンにする" })).toBeVisible();
  expect(await devices()).toBe(0);
  await page.getByRole("link", { name: "概要" }).click();
  await expect(page.getByRole("link", { name: "通知をオンにする" })).toBeVisible();
  await admin.auth.admin.deleteUser(id);
});
