import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, label: "男性会員" | "女性会員" | "管理者") {
  await page.goto("/login");
  await page.getByRole("button", { name: label }).click();
  await expect(page).toHaveURL(label === "管理者" ? /\/admin$/ : /\/discover$/);
}

const cardName = (page: Page) => page.getByTestId("top-card").getByTestId("card-name");

/** 実際のタッチ操作でカードを横に動かす */
async function touchSwipe(page: Page, dx: number) {
  const box = (await page.getByTestId("top-card").boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 3;
  const client = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", px: number) =>
    client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: px, y }] });
  await send("touchStart", x);
  for (let i = 1; i <= 8; i++) await send("touchMove", x + (dx * i) / 8);
  await send("touchEnd", x + dx);
  await client.detach();
}

const swipesOf = (page: Page) =>
  page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem("koiro-demo-v3")!);
    return (db.swipes as { fromId: string; kind: string }[]).map((s) => s.kind);
  });

test("会員登録から年齢確認、プロフィール登録を経て、さがす画面に着く", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "無料ではじめる" }).click();
  await page.getByLabel("ニックネーム").fill("てすと");
  await page.getByText("女性", { exact: true }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "年齢確認へ進む" }).click();

  await expect(page).toHaveURL(/age-check/);
  await page.getByLabel("生年月日").fill("2015-04-01");
  await page.getByRole("button", { name: /サンプル書類/ }).click();
  await page.getByRole("button", { name: "確認して次へ" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "18歳未満" })).toBeVisible();
  await page.goto("/discover");
  await expect(page).toHaveURL(/age-check/);
  await page.getByLabel("生年月日").fill("1997-04-01");
  await page.getByRole("button", { name: /サンプル書類/ }).click();
  await page.getByRole("button", { name: "確認して次へ" }).click();

  await expect(page).toHaveURL(/onboarding/);
  await page.getByRole("button", { name: "サンプル写真1", exact: true }).click();
  await page.getByLabel("お住まいの地域").selectOption("大阪府");
  await page.getByRole("button", { name: "カフェ巡り" }).click();
  await page.getByRole("button", { name: "登録してはじめる" }).click();
  await expect(page).toHaveURL(/discover/);
  await expect(cardName(page)).toBeVisible();
});

test("右スワイプでいいね、左スワイプでスキップ、小さな動きでは戻る", async ({ page }) => {
  await login(page, "男性会員");
  const first = await cardName(page).innerText();
  await touchSwipe(page, 30);
  await page.waitForTimeout(400);
  await expect(cardName(page)).toHaveText(first.replace("\n", ""));
  expect(await swipesOf(page)).toEqual([]);

  await touchSwipe(page, -200);
  await expect.poll(() => swipesOf(page)).toEqual(["skip"]);
  await expect(page.getByTestId("top-card")).toHaveCount(1);
  await page.waitForTimeout(300);
  await touchSwipe(page, 200);
  await expect.poll(() => swipesOf(page)).toEqual(["skip", "like"]);
});

test("マッチングしたらチャットでき、返信が届く。ブロックすると終わる", async ({ page }) => {
  await login(page, "女性会員");
  const sheet = page.getByTestId("match-sheet");
  for (let i = 0; i < 30 && !(await sheet.isVisible()); i++) {
    const ad = page.getByRole("button", { name: "広告を閉じて次の人へ" });
    const before = (await swipesOf(page)).length;
    if (await ad.isVisible()) {
      await ad.click();
      await expect(ad).toBeHidden();
    } else {
      await page.getByRole("button", { name: "いいね", exact: true }).click();
      await expect.poll(async () => (await swipesOf(page)).length).toBe(before + 1);
      await page.waitForTimeout(100);
    }
  }
  await sheet.getByRole("link", { name: "メッセージを送る" }).click();
  await page.getByLabel("メッセージ").fill("はじめまして！");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByText("はじめまして！")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(2, { timeout: 6000 });

  await page.getByRole("button", { name: "通報・ブロック" }).click();
  await page.getByRole("button", { name: /通報する/ }).click();
  await page.getByLabel("金銭の要求・勧誘").check();
  await page.getByRole("button", { name: "通報する" }).click();
  await expect(page.getByText("通報を受け付けました")).toBeVisible();
  await page.getByRole("button", { name: "ブロックする" }).click();
  await expect(page).toHaveURL(/matches/);
  await page.goto("/me/blocked");
  await expect(page.getByRole("button", { name: "解除" })).toHaveCount(1);
});

test("チャットから電話をかけ、終えると履歴が残る", async ({ page }) => {
  await login(page, "男性会員");
  await page.goto("/chat/match-m");
  await page.getByRole("button", { name: "電話をかける" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "電話をかける" }).click();
  await expect(page.getByText("呼び出し中…")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveText("0:01", { timeout: 8000 });
  await page.getByRole("button", { name: "ミュート" }).click();
  await expect(page.getByRole("button", { name: "ミュート" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "通話を終了" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/^音声通話 0:0\d$/)).toBeVisible();

  await page.getByRole("button", { name: "電話をかける" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "電話をかける" }).click();
  await page.getByRole("button", { name: "通話を終了" }).click();
  await expect(page.getByText("音声通話（つながりませんでした）")).toBeVisible();
});

test("10人ごとにスワイプ広告が1枚出て、表示とクリックが管理画面に載る", async ({ page }) => {
  await login(page, "男性会員");
  await page.getByRole("button", { name: /全国/ }).click();
  await page.getByLabel("年齢（下限）").selectOption("18");
  await page.getByLabel("年齢（上限）").selectOption("60");
  await page.getByRole("button", { name: "この条件でさがす" }).click();
  for (let i = 0; i < 10; i++) {
    await expect(page.getByTestId("top-card").getByTestId("swipe-ad")).toHaveCount(0);
    await page.getByRole("button", { name: "スキップ", exact: true }).click();
    await expect.poll(async () => (await swipesOf(page)).length).toBe(i + 1);
  }
  const ad = page.getByTestId("top-card").getByTestId("swipe-ad");
  await expect(ad).toBeVisible();
  const today = () =>
    page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem("koiro-demo-v3")!);
      return (db.adStats as { adId: string; date: string; impressions: number; clicks: number }[]).filter((s) => s.adId === "ad-4").at(-1)!;
    });
  await expect.poll(async () => (await today()).impressions).toBe(1);
  await ad.getByRole("link").click();
  await expect(page.getByText("架空の企業によるダミー広告です")).toBeVisible();
  expect((await today()).clicks).toBe(1);
  await page.getByRole("button", { name: "Koiroに戻る" }).click();
  await page.getByRole("button", { name: "広告を閉じて次の人へ" }).click();
  await expect(cardName(page)).toBeVisible();
});

test("管理画面で会員の停止、通報の対応、スポンサー広告の追加ができる", async ({ page }) => {
  await login(page, "管理者");
  await expect(page.getByTestId("month-revenue")).toContainText("¥");
  await page.getByRole("link", { name: "会員", exact: true }).click();
  await page.getByLabel("会員をさがす").fill("seed-100");
  await expect(page.getByTestId("member-row")).toHaveCount(1);
  await page.getByRole("button", { name: "停止" }).click();
  await expect(page.getByTestId("member-row")).toContainText("停止中");

  await page.getByRole("link", { name: "通報", exact: true }).click();
  await page.getByRole("button", { name: "利用停止にする" }).first().click();
  await expect(page.getByText("利用停止にしました")).toBeVisible();

  await page.getByRole("link", { name: "広告", exact: true }).click();
  await page.getByRole("button", { name: "広告を追加" }).click();
  await page.getByLabel("企業名").fill("架空テスト社");
  await page.getByLabel("見出し").fill("テスト用の広告です");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByTestId("ad-row").filter({ hasText: "架空テスト社" })).toContainText("配信中");
});

test("退会するとトップへ戻り、同じアカウントではログインできない", async ({ page }) => {
  await login(page, "男性会員");
  await page.getByRole("link", { name: "マイページ" }).click();
  await page.getByRole("button", { name: "退会する" }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: "退会する" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("checkbox").check();
  await confirm.click();
  await expect(page).toHaveURL(/login/);
  await page.getByRole("button", { name: "男性会員" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "違います" })).toBeVisible();
});

test("会員は管理画面を開けず、画面は横にはみ出さない", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await login(page, "男性会員");
  await page.goto("/admin");
  await expect(page).toHaveURL(/discover/);
  for (const path of ["/discover", "/matches", "/me", "/me/edit", "/chat/match-m", "/legal"]) {
    await page.goto(path);
    await expect(page.getByRole("status", { name: "読み込み中" })).toHaveCount(0);
    await noOverflow();
    await expect(page.getByTestId("banner-ad")).toHaveCount(path.startsWith("/chat") || path === "/legal" ? 0 : 1);
  }
  await page.goto("/me");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "管理者");
  for (const path of ["/admin", "/admin/members", "/admin/reports", "/admin/ads"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await noOverflow();
  }
  expect(errors).toEqual([]);
});
