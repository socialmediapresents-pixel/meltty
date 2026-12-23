"use client";

import { Camera, Check } from "lucide-react";
import { useState } from "react";
import { AVATAR_IDS, MAX_BIO, MAX_NICKNAME, MAX_TOPICS, TOPICS, TOPIC_IDS, type TopicId } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import { toIconPhoto } from "@/lib/photo-file";
import type { Account, ProfileInput } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Avatar } from "./avatar";
import { Button, ErrorText, Field } from "./ui";

export function ProfileForm({ me, submitLabel, onSaved }: { me: Account; submitLabel: string; onSaved: () => void }) {
  const [form, setForm] = useState<ProfileInput>({ nickname: me.nickname, avatar: me.avatar, photo: me.photo ?? null, bio: me.bio, topics: me.topics });
  const [error, setError] = useState("");
  const set = (patch: Partial<ProfileInput>) => setForm((prev) => ({ ...prev, ...patch }));
  const toggle = (topic: TopicId) => {
    if (form.topics.includes(topic)) set({ topics: form.topics.filter((t) => t !== topic) });
    else if (form.topics.length < MAX_TOPICS) set({ topics: [...form.topics, topic] });
  };

  const choosePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      set({ photo: await toIconPhoto(file) });
      setError("");
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <form
      className="space-y-6"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await getRepository().saveProfile(form);
          onSaved();
        } catch (err) {
          setError(errorMessage(err));
        }
      }}
    >
      <fieldset>
        <legend className="text-sm font-bold">アイコン</legend>
        <div className="my-3 flex items-center gap-4">
          <Avatar id={form.avatar ?? "cloud"} photo={form.photo} className="size-20" />
          <div className="flex flex-1 flex-col items-start">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-5 text-sm font-bold has-focus-visible:outline-2 has-focus-visible:outline-violet"><Camera className="size-4 text-violet" />写真を選ぶ<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choosePhoto} /></label>
            {form.photo && <button type="button" onClick={() => set({ photo: null })} className="min-h-11 px-5 text-sm text-ink-soft underline">写真を外す</button>}
          </div>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-ink-soft">風景やペット、好きな物の写真がおすすめです。QRコードや連絡先が写った写真、ほかの人が写った写真は使えません。運営の確認が終わるまで、相手には下の絵のアイコンが表示されます。試作品では、写真はこのブラウザの中だけに保存されます。</p>
        <div className="grid grid-cols-4 justify-items-center gap-y-3">
          {AVATAR_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={form.avatar === id} onClick={() => set({ avatar: id })} className={`rounded-full ${form.avatar === id ? "ring-3 ring-violet ring-offset-2" : ""}`}><Avatar id={id} className="size-15" /></button>
          ))}
        </div>
      </fieldset>
      <Field label="ニックネーム" hint="本名や連絡先は入力しないでください。"><input className="field" value={form.nickname} maxLength={MAX_NICKNAME} required onChange={(e) => set({ nickname: e.target.value })} /></Field>
      <Field label="ひとこと（任意）" hint={`${form.bio.length} / ${MAX_BIO}文字`}><textarea className="field h-auto py-3 leading-relaxed" rows={2} maxLength={MAX_BIO} value={form.bio} placeholder="例：のんびり返します" onChange={(e) => set({ bio: e.target.value })} /></Field>
      <fieldset>
        <legend className="mb-2 text-sm font-bold">好きな話題（{form.topics.length} / {MAX_TOPICS}）</legend>
        <div className="flex flex-wrap gap-2">
          {TOPIC_IDS.map((id) => {
            const on = form.topics.includes(id);
            return <button key={id} type="button" aria-pressed={on} onClick={() => toggle(id)} className={`flex min-h-10 items-center gap-1 rounded-full border px-4 text-sm ${on ? "border-violet bg-lilac font-bold" : "border-line"}`}>{on && <Check className="size-4 text-violet" />}{TOPICS[id].label}</button>;
          })}
        </div>
      </fieldset>
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full">{submitLabel}</Button>
    </form>
  );
}
