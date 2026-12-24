import { TOPICS } from "@/lib/constants";
import type { PublicProfile } from "@/lib/types";
import { Avatar } from "./avatar";

/** 相手について見せるのは、アイコン・ひとこと・都道府県・趣味だけ */
export function ProfileDetail({ profile }: { profile: PublicProfile }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4"><Avatar id={profile.avatar} photo={profile.photo} className="size-18" /><div className="flex-1">{profile.bio && <p className="leading-relaxed">{profile.bio}</p>}{profile.prefecture && <p className="mt-1 text-sm text-ink-soft">{profile.prefecture}</p>}</div></div>
      {profile.topics.length > 0 && <section><h3 className="mb-2 text-sm font-bold">趣味・好きな話題</h3><ul className="flex flex-wrap gap-1.5">{profile.topics.map((t) => <li key={t} className="rounded-full bg-lilac px-3 py-1 text-xs">{TOPICS[t].label}</li>)}</ul></section>}
      <p className="text-xs leading-relaxed text-ink-soft">性別と年齢は、お互いに表示されません。</p>
    </div>
  );
}
