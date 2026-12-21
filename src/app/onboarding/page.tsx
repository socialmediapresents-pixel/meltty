"use client";

import { AuthShell } from "@/components/auth-shell";
import { ProfileForm } from "@/components/profile-form";

export default function OnboardingPage() {
  return (
    <AuthShell title="プロフィール登録" step="/onboarding">
      {/* 保存すると AuthShell が「さがす」へ移動させる */}
      {(me) => me && <ProfileForm me={me} submitLabel="登録してはじめる" onSaved={() => {}} />}
    </AuthShell>
  );
}
