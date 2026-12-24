"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { StartedTalk } from "@/lib/data/repository";
import type { Ad } from "@/lib/types";
import { errorMessage } from "@/lib/use-query";
import { TalkAdContent } from "./ads";
import { Sheet } from "./sheet";
import { Button } from "./ui";

/** トークを始めて開く。広告を出す回は、adSheet を見せてから進む */
export function useStartTalk() {
  const router = useRouter();
  const [ready, setReady] = useState<{ talkId: string; ad: Ad } | null>(null);
  const [error, setError] = useState("");
  const begin = async (start: () => Promise<StartedTalk>) => {
    setError("");
    try {
      const { talk, ad } = await start();
      if (ad) setReady({ talkId: talk.id, ad });
      else router.push(`/chat/${talk.id}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const open = () => ready && router.push(`/chat/${ready.talkId}`);
  const adSheet = ready && (
    <Sheet title="トークの準備ができました" onClose={open}>
      <TalkAdContent ad={ready.ad} />
      <Button className="mt-4 w-full" onClick={open}>トークへ進む</Button>
    </Sheet>
  );
  return { begin, error, clearError: () => setError(""), adSheet };
}
