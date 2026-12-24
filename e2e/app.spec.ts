import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, label: "会員A" | "会員B" | "管理者") {
  await page.goto("/login");
  await page.getByRole("button", { name: label }).click();
  await expect(page).toHaveURL(label === "管理者" ? /\/admin$/ : /\/board$/);
}

/** 「さがす」で趣味を選び、先頭の人に申し込んで、OK されるまで進める */
async function requestTalk(page: Page, topic: string) {
  await page.goto("/search");
  await page.getByLabel("趣味").selectOption(topic);
  // デモ会員は人が操作するので、自動ではOKしない
  await page.getByTestId("member").filter({ hasNotText: "デモ用" }).first().click();
  await page.getByRole("button", { name: "トークを申し込む" }).click();
  await expect(page.getByRole("link", { name: "トークを開く" })).toBeVisible({ timeout: 6000 });
}

test("会員登録から年齢確認、プロフィール登録を経て、掲示板に着く", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("写真はAIで作ったイメージです。")).toBeVisible();
  await expect.poll(() => page.locator("main img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("link", { name: "ログイン" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("link", { name: "無料ではじめる" }).click();
  await expect(page.getByText("性別")).toHaveCount(0);
  await page.getByLabel("ニックネーム").fill("てすと");
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await page.getByRole("button", { name: "年齢確認へ進む" }).click();

  await expect(page).toHaveURL(/age-check/);
  await page.getByLabel("生年月日").fill("2015-04-01");
  await page.getByRole("button", { name: /サンプル書類/ }).click();
  await page.getByRole("button", { name: "確認して次へ" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "18歳未満" })).toBeVisible();
  await page.goto("/board");
  await expect(page).toHaveURL(/age-check/);
  await page.getByLabel("生年月日").fill("1997-04-01");
  await page.getByRole("button", { name: /サンプル書類/ }).click();
  await page.getByRole("button", { name: "確認して次へ" }).click();

  await expect(page).toHaveURL(/onboarding/);
  await page.getByRole("button", { name: "登録してはじめる" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "アイコンを選んでください" })).toBeVisible();
  await page.getByRole("button", { name: "ねこのアイコン" }).click();
  await page.getByRole("button", { name: "音楽" }).click();
  await page.getByRole("button", { name: "登録してはじめる" }).click();
  await expect(page).toHaveURL(/board/);
  await expect(page.getByTestId("daily")).toBeVisible();
  await expect(page.getByTestId("quota")).toHaveCount(0);
});

test("申し込んでOKされると1対1で話せて、返信が届く。連絡先は送れない", async ({ page }) => {
  await login(page, "会員B");
  await requestTalk(page, "ごはん");
  await page.getByRole("link", { name: "トークを開く" }).click();
  await expect(page).toHaveURL(/chat/);
  await expect(page.getByText("今日のごはんは何でしたか？")).toBeVisible();
  const input = page.getByLabel("メッセージ");
  await input.fill("オムライスです");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByText("オムライスです")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(3, { timeout: 6000 });

  for (const [contact, reason] of [["090-1234-5678", "連絡先は送れません"], ["LINEの話", "禁止用語"], ["https://example.com", "連絡先は送れません"]] as const) {
    await input.fill(contact);
    await page.getByRole("button", { name: "送信" }).click();
    await expect(page.getByRole("alert").filter({ hasText: reason })).toBeVisible();
    await expect(input).toHaveValue(contact);
  }
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "電話をかける" })).toHaveCount(0);
});

test("出会い目的を通報してブロックでき、トークは自分で終えられる", async ({ page }) => {
  await login(page, "会員A");
  await page.goto("/chat/talk-a");
  await page.getByRole("button", { name: "終了・通報・ブロック" }).click();
  await page.getByRole("button", { name: /通報する/ }).click();
  await page.getByLabel("出会い目的・会う約束の誘い").check();
  await page.getByRole("button", { name: "通報する" }).click();
  await expect(page.getByText("通報を受け付けました")).toBeVisible();
  await page.getByRole("button", { name: "ブロックする" }).click();
  await expect(page).toHaveURL(/talks/);
  await page.goto("/me/blocked");
  await expect(page.getByRole("button", { name: "解除" })).toHaveCount(1);

  await requestTalk(page, "雑談");
  await page.getByRole("link", { name: "トークを開く" }).click();
  await expect(page).toHaveURL(/chat/);
  await page.getByRole("button", { name: "終了・通報・ブロック" }).click();
  await page.getByRole("button", { name: /トークを終える/ }).click();
  await page.getByRole("button", { name: "トークを終える" }).click();
  await expect(page).toHaveURL(/talks/);
  await expect(page.getByText("いま続いているトークはありません。")).toBeVisible();
});

test("3回目の申し込みで広告が1枚出て、表示とクリックが集計される", async ({ page }) => {
  await login(page, "会員A");
  for (let i = 0; i < 2; i++) {
    await requestTalk(page, "ゲーム");
    await expect(page.getByTestId("talk-ad")).toHaveCount(0);
  }
  await requestTalk(page, "ゲーム");
  const ad = page.getByTestId("talk-ad");
  await expect(ad).toBeVisible({ timeout: 6000 });
  const today = () =>
    page.evaluate(() => {
      const db = JSON.parse(localStorage.getItem("koiro-demo-v5")!);
      return (db.adStats as { adId: string; impressions: number; clicks: number }[]).filter((s) => s.adId === "ad-4").at(-1)!;
    });
  await expect.poll(async () => (await today()).impressions).toBe(1);
  await ad.getByRole("link").click();
  await expect(page.getByText("架空の企業によるダミー広告です")).toBeVisible();
  expect((await today()).clicks).toBe(1);
  await page.goto("/talks");
  await expect(page.getByRole("list", { name: "続いているトーク" }).getByRole("listitem")).toHaveCount(4);
});

test("管理画面で会員の凍結、通報の対応、スポンサー広告の追加ができる", async ({ page }) => {
  await login(page, "管理者");
  await expect(page.getByTestId("month-revenue")).toContainText("¥");
  await page.getByRole("link", { name: "会員", exact: true }).click();
  await page.getByLabel("会員をさがす").fill("seed-100");
  await expect(page.getByTestId("member-row")).toHaveCount(1);
  await page.getByRole("button", { name: "凍結", exact: true }).click();
  await expect(page.getByTestId("member-row")).toContainText("凍結中");

  await page.getByRole("link", { name: "通報", exact: true }).click();
  await page.getByRole("button", { name: "永久凍結にする" }).first().click();
  await expect(page.getByText("永久凍結にしました")).toBeVisible();

  await page.getByRole("link", { name: "広告", exact: true }).click();
  await page.getByRole("button", { name: "広告を追加" }).click();
  await page.getByLabel("企業名").fill("架空テスト社");
  await page.getByLabel("見出し").fill("テスト用の広告です");
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByTestId("ad-row").filter({ hasText: "架空テスト社" })).toContainText("配信中");
});

test("退会するとトップへ戻り、同じアカウントではログインできない", async ({ page }) => {
  await login(page, "会員A");
  await page.getByRole("link", { name: "マイページ" }).click();
  await page.getByRole("button", { name: "退会する" }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: "退会する" });
  await expect(confirm).toBeDisabled();
  await page.getByRole("checkbox").check();
  await confirm.click();
  await expect(page).toHaveURL(/login/);
  await page.getByRole("button", { name: "会員A" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "違います" })).toBeVisible();
});

test("会員は管理画面を開けず、画面は横にはみ出さない", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const noOverflow = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await login(page, "会員A");
  await page.goto("/admin");
  await expect(page).toHaveURL(/board/);
  for (const path of ["/board", "/search", "/board/thread-1", "/talks", "/me", "/me/edit", "/chat/talk-a", "/legal"]) {
    await page.goto(path);
    await expect(page.getByRole("status", { name: "読み込み中" })).toHaveCount(0);
    await noOverflow();
    await expect(page.getByTestId("banner-ad")).toHaveCount(path.startsWith("/chat") || path.startsWith("/board/") || path === "/legal" ? 0 : 1);
  }
  await page.goto("/me");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "管理者");
  for (const path of ["/admin", "/admin/members", "/admin/photos", "/admin/reports", "/admin/ads"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await noOverflow();
  }
  expect(errors).toEqual([]);
});

test("アイコンに写真を選ぶと確認中になり、管理画面で許可できる", async ({ page }) => {
  await login(page, "会員A");
  await page.goto("/me/edit");
  await page.getByLabel("写真を選ぶ").setInputFiles("public/icon-512.png");
  await expect(page.getByRole("img", { name: "写真のアイコン" })).toBeVisible();
  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page.getByText("写真は確認中")).toBeVisible();
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "管理者");
  await page.getByRole("link", { name: /確認待ちの写真が1件/ }).click();
  await page.getByRole("button", { name: "許可" }).click();
  await expect(page.getByText("確認待ちの写真はありません。")).toBeVisible();
  await page.getByRole("link", { name: "会員", exact: true }).click();
  await expect(page.getByRole("button", { name: "公開中の写真を消す" })).toHaveCount(1);
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "会員A");
  await page.goto("/me");
  await expect(page.getByRole("img", { name: "写真のアイコン" })).toBeVisible();
  await expect(page.getByText("写真は確認中")).toHaveCount(0);
});

test("掲示板でスレッドを作り、返信、お気に入り、検索、削除ができる。募集は書けない", async ({ page }) => {
  await login(page, "会員A");
  await page.getByRole("link", { name: "掲示板" }).click();
  await page.getByRole("button", { name: "スレッドを作る" }).click();
  await page.getByLabel("題名").fill("彼女募集");
  await page.getByLabel("本文").fill("気軽にどうぞ");
  await page.getByRole("button", { name: "作る", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "募集" })).toBeVisible();
  await page.getByLabel("題名").fill("好きなおにぎりの具は？");
  await page.getByRole("button", { name: "作る", exact: true }).click();
  await expect(page.getByRole("heading", { name: "好きなおにぎりの具は？" })).toBeVisible();
  await expect(page.getByTestId("post")).toHaveCount(2, { timeout: 6000 });
  await page.getByLabel("返信", { exact: true }).fill("私は梅です");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByTestId("post")).toHaveCount(3);
  await page.getByRole("button", { name: "お気に入り" }).click();
  await page.getByRole("link", { name: "戻る" }).click();
  await page.getByRole("button", { name: "お気に入り", exact: true }).first().click();
  await expect(page.getByTestId("thread")).toHaveCount(1);
  await page.getByRole("button", { name: "新着順" }).click();
  await page.getByRole("button", { name: "掲示板をさがす" }).click();
  await page.getByLabel("さがす言葉").fill("おにぎり");
  await page.getByTestId("thread").filter({ hasText: "好きなおにぎり" }).getByRole("link").click();
  await page.getByRole("button", { name: "この投稿を消す" }).first().click();
  await page.getByRole("button", { name: "消す", exact: true }).click();
  await expect(page).toHaveURL(/board$/);
  await expect(page.getByText("好きなおにぎりの具は？")).toHaveCount(0);
});

test("掲示板の投稿を通報すると、管理者がその投稿だけを消せる", async ({ page }) => {
  await login(page, "会員A");
  await page.goto("/board/thread-1");
  await page.getByRole("button", { name: "この投稿を通報・ブロック" }).nth(1).click();
  await page.getByRole("button", { name: /通報する/ }).click();
  await page.getByLabel("その他").check();
  await page.getByRole("button", { name: "通報する" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "閉じる" }).last().click();
  await page.goto("/me");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "管理者");
  await page.goto("/admin/reports");
  await expect(page.getByText("豚汁とおにぎりです。")).toBeVisible();
  await page.getByRole("button", { name: "投稿だけを消す" }).click();
  await expect(page.getByText("投稿を消しました")).toBeVisible();
});

test("スレッドに写真を付けると、許可されるまでほかの会員には見えない", async ({ page }) => {
  const switchTo = async (label: "会員A" | "会員B" | "管理者") => {
    if (label !== "会員B") await page.goto("/me");
    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL(/login/);
    await login(page, label);
  };
  await login(page, "会員A");
  await page.goto("/board");
  await page.getByRole("button", { name: "スレッドを作る" }).click();
  await page.getByLabel("題名").fill("写真つきのスレッド");
  await page.getByLabel("本文").fill("どうぞ");
  await page.getByLabel("写真を選ぶ").setInputFiles("public/icon-512.png");
  await expect(page.getByRole("img", { name: "選んだ写真" })).toBeVisible();
  await page.getByRole("button", { name: "作る", exact: true }).click();
  await expect(page.getByText("写真は確認中です。")).toBeVisible();
  const thread = page.url();

  await switchTo("管理者");
  await page.getByRole("link", { name: "写真", exact: true }).click();
  await expect(page.getByTestId("pending-photo")).toContainText("写真つきのスレッド");
  await switchTo("会員B");
  await page.goto(thread);
  await expect(page.getByRole("heading", { name: "写真つきのスレッド" })).toBeVisible();
  await expect(page.getByRole("img", { name: "スレッドの写真" })).toHaveCount(0);

  await switchTo("管理者");
  await page.getByRole("link", { name: "写真", exact: true }).click();
  await page.getByRole("button", { name: "許可" }).click();
  await expect(page.getByText("確認待ちの写真はありません。")).toBeVisible();
  await switchTo("会員B");
  await page.goto(thread);
  await expect(page.getByRole("img", { name: "スレッドの写真" })).toBeVisible();
});

test("返信に写真を付けると確認中になり、許可後にほかの会員にも見える", async ({ page }) => {
  await login(page, "会員A");
  await page.goto("/board/thread-1");
  await page.getByLabel("写真を選ぶ").setInputFiles("public/icon-512.png");
  await expect(page.getByRole("img", { name: "選んだ写真" })).toBeVisible();
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "ひとこと添えて" })).toBeVisible();
  await page.getByLabel("返信", { exact: true }).fill("焼きそばです");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByText("写真は確認中です。")).toBeVisible();
  await expect(page.getByRole("img", { name: "選んだ写真" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await page.goto("/me");
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "管理者");
  await page.getByRole("link", { name: "写真", exact: true }).click();
  await expect(page.getByTestId("pending-photo")).toContainText("掲示板の返信");
  await page.getByRole("button", { name: "許可" }).click();
  await expect(page.getByText("確認待ちの写真はありません。")).toBeVisible();
  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).toHaveURL(/login/);
  await login(page, "会員B");
  await page.goto("/board/thread-1");
  await expect(page.getByRole("img", { name: "返信の写真" })).toBeVisible();
});

test("有料プランを始めるまでは、料金の案内がなく、4人目にも申し込める", async ({ page }) => {
  await login(page, "会員A");
  for (let i = 0; i < 4; i++) {
    await requestTalk(page, "ペット");
    await expect(page.getByTestId("quota")).toHaveCount(0);
  }
  for (const path of ["/", "/about", "/signup", "/me", "/legal"]) {
    await page.goto(path);
    await expect(page.getByText("Koiro").or(page.getByRole("heading")).first()).toBeVisible();
    await expect(page.getByText(/プレミアム|980|返金/), path).toHaveCount(0);
  }
  await page.goto("/premium");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.getByText(/プレミアム|980/)).toHaveCount(0);
});

test("都道府県と趣味で相手をさがして申し込める。性別ではさがせない", async ({ page }) => {
  await login(page, "会員A");
  await page.getByRole("link", { name: "さがす", exact: true }).click();
  await expect(page.getByTestId("member")).toHaveCount(20);
  await expect(page.getByRole("combobox")).toHaveCount(2);
  await expect(page.getByText("性別")).toHaveCount(0);
  await page.getByLabel("都道府県").selectOption("東京都");
  await page.getByLabel("趣味").selectOption("音楽");
  await expect(page.getByRole("status")).toHaveText(/^\d人$/);
  const first = page.getByTestId("member").first();
  await expect(first).toContainText("東京都");
  await expect(first).toContainText("音楽");
  await first.click();
  await expect(page.getByLabel("話したいこと")).toHaveValue("music");
  await page.getByRole("button", { name: "トークを申し込む" }).click();
  await expect(page.getByText("返事を待っています。")).toBeVisible();
  await page.getByRole("link", { name: "トークを開く" }).click({ timeout: 6000 });
  await expect(page).toHaveURL(/chat/);
  await expect(page.getByText("今日は何を聴きましたか？")).toBeVisible();

  await page.goto("/me/edit");
  await page.getByLabel("都道府県（任意）").selectOption("沖縄県");
  await page.getByRole("button", { name: "保存" }).click();
  await expect(page).toHaveURL(/me$/);
  await page.goto("/me/edit");
  await expect(page.getByLabel("都道府県（任意）")).toHaveValue("沖縄県");
});

test("掲示板から会員どうしで申し込み、断るかOKできる。断ったことは伝わらない", async ({ page }) => {
  const switchTo = async (label: "会員A" | "会員B") => {
    await page.goto("/me");
    await page.getByRole("button", { name: "ログアウト" }).click();
    await expect(page).toHaveURL(/login/);
    await login(page, label);
  };
  await login(page, "会員B");
  await page.goto("/board/thread-1");
  await page.getByLabel("返信", { exact: true }).fill("お茶漬けです");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByText("お茶漬けです")).toBeVisible();
  await expect(page.getByRole("button", { name: "みづきさんのプロフィール" })).toHaveCount(0);

  await switchTo("会員A");
  await page.goto("/board/thread-1");
  await page.getByRole("button", { name: "みづきさんのプロフィール" }).click();
  await expect(page.getByLabel("話したいこと")).toHaveValue("food");
  await page.getByRole("button", { name: "トークを申し込む" }).click();
  await expect(page.getByText("返事を待っています。")).toBeVisible();
  await page.goto("/talks");
  await expect(page.getByTestId("sent")).toContainText("みづき");
  // デモで届いている申し込みを断る
  await expect(page.getByRole("link", { name: /新着\s*2/ })).toBeVisible();
  await page.getByTestId("received").getByRole("button", { name: "断る" }).click();
  await expect(page.getByTestId("received")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

  await switchTo("会員B");
  await page.goto("/talks");
  await expect(page.getByTestId("received")).toHaveCount(2);
  await page.getByTestId("received").filter({ hasText: "ゆうき" }).getByRole("button", { name: "OKして話す" }).click();
  await expect(page).toHaveURL(/chat/);
  await page.getByLabel("メッセージ").fill("はじめまして");
  await page.getByRole("button", { name: "送信" }).click();
  await switchTo("会員A");
  await page.goto("/talks");
  await expect(page.getByTestId("sent")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /みづき/ })).toContainText("はじめまして");
});

test("トークタイムのお知らせが時間で変わり、公式の今日のお題に返信できる", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-10T20:30:00+09:00"));
  await login(page, "会員A");
  await expect(page.getByTestId("talk-time")).toContainText("今夜21時からトークタイム");
  await page.clock.setFixedTime(new Date("2027-01-10T21:30:00+09:00"));
  await page.reload();
  await expect(page.getByTestId("talk-time")).toContainText("いまはトークタイムです");
  await page.goto("/board");
  await page.getByTestId("daily").click();
  await expect(page.getByTestId("post")).toContainText("公式");
  await expect(page.getByRole("button", { name: "この投稿を通報・ブロック" })).toHaveCount(0);
  await page.getByLabel("返信", { exact: true }).fill("書いてみました");
  await page.getByRole("button", { name: "送信" }).click();
  await expect(page.getByTestId("post")).toHaveCount(2);
  await page.getByRole("link", { name: "戻る" }).click();
  await expect(page.getByTestId("daily")).toContainText("返信1件");
});

test("お知らせページは横にはみ出さず、入力欄がなく、規約へ進める", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "お知らせページ" }).click();
  await expect(page.getByRole("heading", { name: /0円/ })).toBeVisible();
  await expect(page.locator("input, textarea, select")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Instagramで見る" })).toHaveAttribute("href", "https://www.instagram.com/koiro20261224/");
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), String(width)).toBeLessThanOrEqual(0);
  }
  await page.getByRole("link", { name: "利用規約（下書き）" }).click();
  await expect(page).toHaveURL(/legal/);
});
