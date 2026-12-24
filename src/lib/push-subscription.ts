/** この端末の、いまの通知の登録。なければ null */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  return (await (await navigator.serviceWorker.getRegistration("/"))?.pushManager?.getSubscription()) ?? null;
}
