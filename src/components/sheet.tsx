"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

/** 下から出るシート。開いている間だけ描画する使い方を想定 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white text-ink backdrop:bg-ink/45 sm:my-auto sm:rounded-3xl"
    >
      <div className="animate-[sheet-up_0.24s_ease-out] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="閉じる" className="-mr-2 grid size-11 place-items-center rounded-full text-ink-soft"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
