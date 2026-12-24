import { PushSettings } from "@/components/push-settings";

export default function AdminNotificationsPage() {
  return (
    <section className="rounded-2xl bg-white py-5">
      <h1 className="px-4 text-xl font-bold">お知らせ通知</h1>
      <PushSettings items={["新しい通報が届いた", "確認待ちの写真が届いた"]} note="通報の内容や写真は、通知には出ません。" />
    </section>
  );
}
