import { expect, test } from "@playwright/test";

test("アプリの中だけで、ログインからスレッド、トーク、読み込み直しまで動く", async ({ page }) => {
  const missing: string[] = [];
  let loads = 0;
  page.on("response", (r) => { if (r.status() >= 400) missing.push(r.url()); });
  page.on("request", (r) => { if (r.isNavigationRequest()) loads += 1; });
  await page.goto("/");
  await page.getByRole("link", { name: "ログイン" }).click();
  await page.getByRole("button", { name: "会員A" }).click();
  await expect(page).toHaveURL(/\/board$/);

  await page.locator('a[href^="/board/view?id="]').last().click();
  await expect(page).toHaveURL(/\/board\/view\?id=/);
  await expect(page.getByRole("button", { name: "送信" }).or(page.getByRole("textbox")).first()).toBeVisible();
  await expect(page.getByText("このスレッドは見られません")).toHaveCount(0);

  await page.getByRole("link", { name: "戻る" }).click();
  await page.getByRole("link", { name: /トーク/ }).last().click();
  await expect(page).toHaveURL(/\/talks$/);
  await page.locator('a[href^="/chat/view?id="]').first().click();
  await expect(page).toHaveURL(/\/chat\/view\?id=/);
  await expect(page.getByText("このトークは終了しました")).toHaveCount(0);
  await expect(page.getByTestId("banner-ad")).toHaveCount(0);
  await expect(page.getByRole("textbox")).toBeVisible();
  // 画面を移っても、丸ごとの読み込み直しは起きない（起きるとアプリでは最初の画面に戻ってしまう）
  expect(loads).toBe(1);
  expect(missing).toEqual([]);

  // アプリを開き直すと、いつも最初の画面から始まり、ログイン中なら掲示板へ進む
  await page.goto("/");
  await expect(page).toHaveURL(/\/board$/);
});

test("すべての画面を開ける", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  for (const [name, path] of [["規約の下書き", "/legal"], ["お知らせページ", "/about"]] as const) {
    await page.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await page.goBack();
  }
  await page.getByRole("link", { name: "無料ではじめる" }).click();
  await expect(page.getByRole("heading", { name: "会員登録" })).toBeVisible();
  expect(errors).toEqual([]);
});
