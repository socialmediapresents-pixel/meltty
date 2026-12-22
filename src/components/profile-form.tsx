"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { AVATAR_IDS, MAX_BIO, MAX_NICKNAME, MAX_TOPICS, TOPICS, TOPIC_IDS, type TopicId } from "@/lib/constants";
import { getRepository } from "@/lib/data";
import type { Account, ProfileInput } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { Avatar } from "./avatar";
import { Button, ErrorText, Field } from "./ui";

export function ProfileForm({ me, submitLabel, onSaved }: { me: Account; submitLabel: string; onSaved: () => void }) {
  const [form, setForm] = useState<ProfileInput>({ nickname: me.nickname, avatar: me.avatar, bio: me.bio, topics: me.topics });
  const [error, setError] = useState("");
  const set = (patch: Partial<ProfileInput>) => setForm((prev) => ({ ...prev, ...patch }));
  const toggle = (topic: TopicId) => {
    if (form.topics.includes(topic)) set({ topics: form.topics.filter((t) => t !== topic) });
    else if (form.topics.length < MAX_TOPICS) set({ topics: [...form.topics, topic] });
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
        <p className="mt-1 mb-3 text-xs text-ink-soft">顔写真は使いません。この中から選んでください。</p>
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
