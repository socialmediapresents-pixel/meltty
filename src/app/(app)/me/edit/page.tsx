"use client";

import { useRouter } from "next/navigation";
import { ProfileForm } from "@/components/profile-form";
import { Loading, PageHeader } from "@/components/ui";
import { useQuery } from "@/lib/use-query";

export default function EditProfilePage() {
  const router = useRouter();
  const { data: me } = useQuery((repo) => repo.getMe());
  return (
    <>
      <PageHeader title="プロフィールを編集" back="/me" />
      {me ? <div className="flex-1 overflow-y-auto px-5 pt-2 pb-8"><ProfileForm me={me} submitLabel="保存する" onSaved={() => router.push("/me")} /></div> : <Loading />}
    </>
  );
}
