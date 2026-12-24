import { PushSettings } from "@/components/push-settings";
import { PageHeader } from "@/components/ui";

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="お知らせ通知" back="/me" />
      <PushSettings items={["トークの申し込みが届いた", "申し込みが OK された", "メッセージが届いた"]} note="通知には相手のニックネームが出ます。メッセージの中身は出ません。" />
    </>
  );
}
