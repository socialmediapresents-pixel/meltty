"use client";

import { useRouter } from "next/navigation";
import { AdArt, AdLabel } from "@/components/ads";
import { Button, Loading, Screen } from "@/components/ui";
import { useDetailId } from "@/lib/paths";
import { useQuery } from "@/lib/use-query";

/** 広告の遷移先。試作品では外部サイトへは移動しない */
export function AdView() {
  const id = useDetailId();
  const router = useRouter();
  const { data: ad } = useQuery((repo) => repo.getAd(id), id);
  return (
    <Screen>
      {ad === undefined ? <Loading /> : (
        <main className="flex flex-1 flex-col overflow-y-auto">
          {ad ? (
            <>
              <AdArt icon={ad.icon} className="h-64 w-full" iconClass="size-24" />
              <div className="p-6">
                <p className="flex items-center gap-2 text-sm text-ink-soft"><AdLabel />{ad.sponsor}</p>
                <h1 className="mt-2 text-2xl leading-snug font-bold">{ad.title}</h1>
                <p className="mt-3 leading-relaxed">{ad.body}</p>
                <p className="mt-6 rounded-2xl bg-mist p-4 text-sm leading-relaxed text-ink-soft">これは架空の企業によるダミー広告です。本番では、ここで広告主のサイトが開きます。</p>
              </div>
            </>
          ) : <p className="p-6">この広告は掲載を終了しました。</p>}
          <div className="mt-auto p-6"><Button variant="secondary" className="w-full" onClick={() => router.back()}>Koiroに戻る</Button></div>
        </main>
      )}
    </Screen>
  );
}
