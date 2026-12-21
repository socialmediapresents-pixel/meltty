"use client";

import { useEffect, useState } from "react";
import { getRepository, type MeetlyRepository } from "./data";

export interface QueryState<T> {
  data: T | undefined;
  error: Error | undefined;
}

/** データを読み、変更があれば自動で読み直す。key が変わったときも読み直す。 */
export function useQuery<T>(fetcher: (repo: MeetlyRepository) => Promise<T>, key = ""): QueryState<T> {
  const [state, setState] = useState<QueryState<T> & { key: string }>({ data: undefined, error: undefined, key });
  useEffect(() => {
    let latest = 0;
    let alive = true;
    const repo = getRepository();
    const run = () => {
      const turn = ++latest;
      const isCurrent = () => alive && turn === latest;
      fetcher(repo).then(
        (data) => isCurrent() && setState({ data, error: undefined, key }),
        (error: Error) => isCurrent() && setState((prev) => ({ ...prev, error, key })),
      );
    };
    run();
    const unsubscribe = repo.subscribe(run);
    return () => {
      alive = false;
      unsubscribe();
    };
    // fetcher は毎回新しい関数になるため、読み直しの合図は key だけにする
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "エラーが発生しました。もう一度お試しください。";
}
