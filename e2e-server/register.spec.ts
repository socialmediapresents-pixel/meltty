import { expect, test, type APIRequestContext } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL = "http://127.0.0.1:54321", SUPABASE_SECRET_KEY = "" } = process.env;
if (!/127\.0\.0\.1|localhost/.test(SUPABASE_URL)) throw new Error("このテストは手元のサーバーだけで動かします。");
const admin = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const run = Date.now().toString(36);
const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** 手元のサーバーが送ったメールから、いちばん新しいリンクを取り出す */
async function mailLink(request: APIRequestContext, to: string, count: number) {
  let link = "";
  await expect.poll(async () => {
    const { messages } = await (await request.get(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json();
    if (messages.length < count) return false;
    const { Text } = await (await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
    link = Text.match(/https?:\/\/[^\s)]+verify[^\s)]+/)?.[0] ?? "";
    return Boolean(link);
  }).toBe(true);
  return link;
}

test("登録、確認メール、年齢確認、掲示板、パスワードの決め直し、退会まで進める", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const email = `ui-${Date.now().toString(36)}@example.com`;
  await page.goto("/signup");
  await expect(page.getByText("試作品")).toHaveCount(0);
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード").fill("first-password-1");
  await page.getByLabel("ニックネーム").fill("あおい");
  await page.getByLabel("招待コード").fill("wrong-code");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "年齢確認へ進む" }).click();
  await expect(page.getByText("招待コードを確認してください")).toBeVisible();
  await page.getByLabel("招待コード").fill("koiro-local");
  await page.getByRole("button", { name: "年齢確認へ進む" }).click();
  await expect(page.getByRole("heading", { name: "確認メールを送りました" })).toBeVisible();

  await page.goto(await mailLink(request, email, 1));
  await expect(page).toHaveURL(/\/age-check/);
  await expect(page.getByText("本人確認書類")).toHaveCount(0);
  await page.getByLabel("生年月日").fill("1995-06-15");
  await page.getByRole("button", { name: "確認して次へ" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  await expect(page.getByLabel("ニックネーム")).toHaveValue("あおい");
  await page.getByRole("button", { name: "ねこ" }).click();
  await page.locator("form button[type=submit]").click();
  await expect(page).toHaveURL(/\/board/);
  await expect(page.getByTestId("daily")).toBeVisible();

  await page.getByRole("button", { name: "スレッドを作る" }).click();
  await page.getByLabel("題名").fill("はじめまして");
  await page.getByLabel("本文").fill("よろしくお願いします");
  await page.getByRole("button", { name: /作る|投稿/ }).last().click();
  await expect(page.getByRole("heading", { name: "はじめまして" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("よろしくお願いします")).toBeVisible();

  await page.goto("/me");
  await expect(page.getByText("デモ")).toHaveCount(0);
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "会員A" })).toHaveCount(0);
  await page.getByRole("link", { name: "パスワードを忘れた方" }).click();
  await expect(page).toHaveURL(/\/reset-password/); // ログイン画面にも同じ名前の欄がある
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByRole("button", { name: "メールを送る" }).click();
  await expect(page.getByText("メールが届きます")).toBeVisible();
  await page.goto(await mailLink(request, email, 2));
  await expect(page).toHaveURL(/\/new-password/);
  await page.getByLabel("新しいパスワード").fill("second-password-2");
  await page.getByRole("button", { name: "変更する" }).click();
  await expect(page).toHaveURL(/\/board/);

  await page.goto("/me");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード", { exact: true }).fill("first-password-1");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.getByText("メールアドレスまたはパスワードが違います")).toBeVisible();
  await page.getByLabel("パスワード", { exact: true }).fill("second-password-2");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/board/);

  await page.goto("/me");
  await page.getByRole("button", { name: "退会する" }).click();
  await page.getByLabel("削除されることを確認しました").check();
  await page.getByRole("button", { name: "退会する" }).last().click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("メールアドレス").fill(email);
  await page.getByLabel("パスワード", { exact: true }).fill("second-password-2");
  await page.getByRole("button", { name: "ログイン" }).click();
  await expect(page.getByText("メールアドレスまたはパスワードが違います")).toBeVisible();
  expect(errors).toEqual([]);
});

test("受付を開くと、招待コードの欄が消えて、コードなしで登録できる", async ({ page }) => {
  await admin.from("registration").update({ is_open: true }).eq("only_row", true).throwOnError();
  try {
    await page.goto("/signup");
    await page.getByLabel("メールアドレス").fill(`open-${run}@example.com`);
    await page.getByLabel("パスワード").fill("first-password-1");
    await page.getByLabel("ニックネーム").fill("ひらく");
    for (const box of await page.getByRole("checkbox").all()) await box.check();
    await expect(page.getByLabel("招待コード")).toHaveCount(0);
    await page.getByRole("button", { name: "年齢確認へ進む" }).click();
    await expect(page.getByRole("heading", { name: "確認メールを送りました" })).toBeVisible();
  } finally {
    await admin.from("registration").update({ is_open: false }).eq("only_row", true).throwOnError();
  }
});
