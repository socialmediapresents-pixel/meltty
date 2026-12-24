import { PushNotifications } from "@capacitor/push-notifications";
import { AppError, getRepository } from "./data";
import { toLocalPath } from "./paths";
import type { PushState } from "./push";

/** iPhone アプリの通知。アプリに入れる版だけが読み込む */
const KEY = "koiro-app-device";

export const savedToken = () => window.localStorage.getItem(KEY);

export async function forgetToken() {
  window.localStorage.removeItem(KEY);
  await PushNotifications.unregister();
}

export async function nativeState(): Promise<PushState> {
  const { receive } = await PushNotifications.checkPermissions();
  if (receive === "denied") return "denied";
  return receive === "granted" && savedToken() ? "on" : "off";
}

/** Apple から、この端末の宛先をもらう */
async function register(): Promise<string> {
  let finish: (token: string | null) => void = () => undefined;
  const answer = new Promise<string | null>((done) => { finish = done; });
  const listeners = await Promise.all([
    PushNotifications.addListener("registration", ({ value }) => finish(value.toLowerCase())),
    PushNotifications.addListener("registrationError", () => finish(null)),
  ]);
  const timer = window.setTimeout(() => finish(null), 15_000);
  try {
    await PushNotifications.register();
    const token = await answer;
    if (!token) throw new AppError("この端末では、通知を受け取れませんでした。電波の状態を確認して、もう一度お試しください。");
    return token;
  } finally {
    window.clearTimeout(timer);
    await Promise.all(listeners.map((l) => l.remove()));
  }
}

async function save() {
  const token = await register();
  const old = savedToken();
  await getRepository().saveAppDevice(token);
  window.localStorage.setItem(KEY, token);
  if (old && old !== token) await getRepository().removeAppDevice(old);
}

export async function enableNative(): Promise<PushState> {
  const { receive } = await PushNotifications.requestPermissions();
  if (receive !== "granted") return receive === "denied" ? "denied" : "off";
  await save();
  return "on";
}

export async function disableNative() {
  const token = savedToken();
  if (token) await getRepository().removeAppDevice(token);
  await forgetToken();
}

/** 端末の宛先は変わることがあるので、アプリを開くたびに伝え直す */
export async function syncNative() {
  if (await nativeState() === "on") await save();
}

/** アプリが閉じていた間に押された通知も、ここで受け取れる */
export async function listenTaps(open: (path: string) => void): Promise<() => void> {
  const listener = await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
    const path = toLocalPath((notification.data as { path?: unknown } | undefined)?.path);
    if (path) open(path);
  });
  return () => void listener.remove();
}
