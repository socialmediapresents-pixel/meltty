import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { IS_APP } from "@/lib/constants";

export function Wordmark({ className = "text-3xl" }: { className?: string }) {
  return <span className={`brand-gradient bg-clip-text pr-0.5 font-brand leading-none font-semibold text-transparent ${className}`}>Koiro</span>;
}

const VARIANTS = {
  primary: "brand-gradient text-white shadow-[0_10px_22px_-12px_rgb(124_58_237/0.8)]",
  secondary: "border border-line bg-white text-ink",
  danger: "bg-[#b3261e] text-white",
  quiet: "text-ink-soft",
};

export function buttonClass(variant: keyof typeof VARIANTS = "primary", extra = "", compact = false) {
  return `inline-flex min-h-12 items-center justify-center gap-2 rounded-full ${compact ? "px-3 text-sm" : "px-6 text-[15px]"} font-bold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-45 ${VARIANTS[variant]} ${extra}`;
}

export function Button({ variant = "primary", compact = false, className = "", ...props }: React.ComponentProps<"button"> & { variant?: keyof typeof VARIANTS; compact?: boolean }) {
  return <button type="button" {...props} className={buttonClass(variant, className, compact)} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-relaxed text-ink-soft">{hint}</span>}
    </label>
  );
}

export function ErrorText({ children }: { children: string }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl bg-[#fdeeed] px-4 py-3 text-sm text-[#8f1d17]">{children}</p>;
}

export function PageHeader({ title, back, right }: { title: string; back?: string; right?: React.ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-1 bg-white px-4">
      {back && <Link href={back} aria-label="戻る" className="-ml-3 grid size-11 place-items-center"><ChevronLeft className="size-6" /></Link>}
      <h1 className="flex-1 truncate text-lg font-bold">{title}</h1>
      {right}
    </header>
  );
}

/** スマートフォンの幅に収めた1画面 */
export function Screen({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex h-dvh w-full max-w-md flex-col bg-white pt-[env(safe-area-inset-top)] sm:shadow-card">{children}</div>;
}

/** 電波が悪いなどで長くかかったときは、読み込み直すボタンを出す */
export function Loading() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6" role="status" aria-label="読み込み中">
      <span className="size-8 animate-spin rounded-full border-[3px] border-lilac border-t-violet" />
      <div className="appear-late text-center text-sm text-ink-soft">
        <p>時間がかかっています。電波の状態を確認してください。</p>
        <button type="button" className="min-h-11 text-violet underline" onClick={() => IS_APP ? window.location.replace("/") : window.location.reload()}>読み込み直す</button>
      </div>
    </div>
  );
}
