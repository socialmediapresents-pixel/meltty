import { TOPICS } from "@/lib/constants";
import type { PublicProfile } from "@/lib/types";
import { Avatar } from "./avatar";

/** 相手について見せるのは、アイコン・ひとこと・好きな話題だけ */
export function ProfileDetail({ profile }: { profile: PublicProfile }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4"><Avatar id={profile.avatar} photo={profile.photo} className="size-18" />{profile.bio && <p className="flex-1 leading-relaxed">{profile.bio}</p>}</div>
      {profile.topics.length > 0 && <section><h3 className="mb-2 text-sm font-bold">好きな話題</h3><ul className="flex flex-wrap gap-1.5">{profile.topics.map((t) => <li key={t} className="rounded-full bg-lilac px-3 py-1 text-xs">{TOPICS[t].label}</li>)}</ul></section>}
      <p className="text-xs leading-relaxed text-ink-soft">性別、年齢、住んでいる地域は、お互いに表示されません。</p>
    </div>
  );
}
