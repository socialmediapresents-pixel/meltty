// お知らせ通知を受け取る部品。画面が閉じていても、端末がこのファイルを動かす
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const openWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

// アプリの中で画面を移っても window.url は変わらないので、いまの場所は画面に聞く。答えがなければ見ていないとみなす
const pathOf = (client) => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = (event) => done(event.data);
  setTimeout(() => done(null), 500);
  client.postMessage("where", [port2]);
});

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data.json(); } catch { /* 中身がなくても、通知は必ず出す決まり */ }
  const path = typeof data.path === "string" && /^\/[\w-]/.test(data.path) ? data.path : "/";
  event.waitUntil((async () => {
    const visible = (await openWindows()).filter((w) => w.visibilityState === "visible");
    const watching = (await Promise.all(visible.map(pathOf))).includes(path);
    // そのトークを見ている間は、音を出さずにすぐ消す。通知を出さないと、端末が受け取りを止めることがある
    await self.registration.showNotification("Koiro", { body: data.message || "新しいお知らせがあります", icon: "/icon-192.png", tag: path, renotify: !watching, silent: watching, data: { path } });
    if (watching) for (const n of await self.registration.getNotifications({ tag: path })) n.close();
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { path } = event.notification.data;
  event.waitUntil((async () => {
    const [open] = await openWindows();
    if (!open) return self.clients.openWindow(path);
    await open.focus();
    if ((await pathOf(open)) !== path) await open.navigate(path).catch(() => self.clients.openWindow(path));
  })());
});
