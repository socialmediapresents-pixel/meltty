"use client";

import { Camera } from "lucide-react";
import { toPhotoData, type PhotoKind } from "@/lib/photo-file";
import { errorMessage } from "@/lib/use-query";

/** 端末の写真を選ぶボタン。小さくした画像データを返す */
export function PhotoButton({ kind, onPhoto, onError, iconOnly = false }: { kind: PhotoKind; onPhoto: (photo: string) => void; onError: (message: string) => void; iconOnly?: boolean }) {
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
  return (
    <label className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-bold has-focus-visible:outline-2 has-focus-visible:outline-violet ${iconOnly ? "size-12 shrink-0" : "min-h-11 border border-line px-5"}`}>
      <Camera aria-hidden className={`text-violet ${iconOnly ? "size-6" : "size-4"}`} /><span className={iconOnly ? "sr-only" : ""}>写真を選ぶ</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} />
    </label>
  );
}
