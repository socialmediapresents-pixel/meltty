import { IS_APP } from "./constants";
import { AppError, getRepository } from "./data";
import { currentSubscription } from "./push-subscription";

/** install は、iPhone でホーム画面に追加する前。denied は、端末の設定で通知が止められている */
export type PushState = "unsupported" | "install" | "denied" | "off" | "on";

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export async function pushState(): Promise<PushState> {
  if (IS_APP) return (await import("./push-native")).nativeState();
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIos() && !window.matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && (await currentSubscription()) ? "on" : "off";
}

// ログアウトすると端末の登録は外れる。オンにしていた人がログインし直したら、押し直さなくても元に戻す
const WANTED = "koiro-push";
/** 自動でオンに戻したことを、画面の案内に伝える */
export const PUSH_CHANGED = "koiro-push-changed";

async function save(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new AppError("この端末では、通知を受け取れませんでした。");
  await getRepository().savePush({ endpoint, p256dh: keys.p256dh, auth: keys.auth });
}

/** 必ずボタンを押したときに呼ぶ。iPhone は、それ以外では許可の画面を出さない */
export async function enablePush(): Promise<PushState> {
  if (IS_APP) return (await import("./push-native")).enableNative();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const key = await getRepository().getPushKey();
  if (!key) throw new AppError("通知は、いま準備中です。");
  await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription: PushSubscription;
  try {
    subscription = (await pushManager.getSubscription()) ?? await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  } catch {
    throw new AppError("この端末では、通知を受け取れませんでした。電波の状態を確認して、もう一度お試しください。");
  }
  try {
    await save(subscription);
  } catch (e) {
    await subscription.unsubscribe();
    throw e;
  }
  localStorage.setItem(WANTED, "1");
  return "on";
}

export async function disablePush() {
  if (IS_APP) return (await import("./push-native")).disableNative();
  localStorage.removeItem(WANTED);
  const subscription = await currentSubscription();
  if (!subscription) return;
  await getRepository().removePush(subscription.endpoint);
  await subscription.unsubscribe();
}

/** 端末の宛先は変わることがあるので、アプリを開くたびにサーバーへ伝え直す */
export async function syncPush() {
  if (IS_APP) return (await import("./push-native")).syncNative();
  const subscription = await currentSubscription();
  if (subscription) await save(subscription);
  else if (localStorage.getItem(WANTED) && Notification.permission === "granted") {
    await enablePush();
    window.dispatchEvent(new Event(PUSH_CHANGED));
  }
}

/** 受け取る部品（public/sw.js）に、いま見ている画面を答える。見ているトークの通知を鳴らさないため */
export function answerWhere(): () => void {
  if (IS_APP || !("serviceWorker" in navigator)) return () => undefined;
  const answer = (event: MessageEvent) => {
    if (event.data === "where") event.ports[0]?.postMessage(window.location.pathname);
  };
  navigator.serviceWorker.addEventListener("message", answer);
  return () => navigator.serviceWorker.removeEventListener("message", answer);
}

/** アプリの通知を押したときに、そのトークを開く。ブラウザでは public/sw.js が開く */
export function onPushTap(open: (path: string) => void): () => void {
  if (!IS_APP) return () => undefined;
  const ready = import("./push-native").then(({ listenTaps }) => listenTaps(open));
  return () => void ready.then((stop) => stop());
}
