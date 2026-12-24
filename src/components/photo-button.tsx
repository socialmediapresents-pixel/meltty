"use client";

import { Camera } from "lucide-react";
import { toPhotoData, type PhotoKind } from "@/lib/photo-file";
import { errorMessage } from "@/lib/use-query";

/** 端末の写真を選ぶボタン。小さくした画像データを返す */
export function PhotoButton({ kind, onPhoto, onError }: { kind: PhotoKind; onPhoto: (photo: string) => void; onError: (message: string) => void }) {
  const choose = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      onPhoto(await toPhotoData(file, kind));
      onError("");
    } catch (err) {
      onError(errorMessage(err));
    }
  };
  return <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line px-5 text-sm font-bold has-focus-visible:outline-2 has-focus-visible:outline-violet"><Camera className="size-4 text-violet" />写真を選ぶ<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} /></label>;
}
