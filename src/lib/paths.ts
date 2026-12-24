import { useParams, useSearchParams } from "next/navigation";
import { IS_APP } from "./constants";

type Kind = "chat" | "board" | "ad";

/** 個別の画面の住所。アプリの中には画面を1枚ずつしか入れられないので、id は ? の後ろに付ける */
export const detailPath = (kind: Kind, id: string) => (IS_APP ? `/${kind}/view?id=${encodeURIComponent(id)}` : `/${kind}/${id}`);

/** 通知などで届いた住所を、いまの版の住所に直す。知らない形なら null */
export function toLocalPath(path: unknown): string | null {
  if (typeof path !== "string") return null;
  const [, kind, id] = /^\/(chat|board)\/([\w-]+)$/.exec(path) ?? [];
  if (kind && id) return detailPath(kind as Kind, id);
  return path === "/talks" || path === "/me/notifications" ? path : null;
}

export function useDetailId(): string {
  const { id } = useParams<{ id: string }>();
  const query = useSearchParams().get("id");
  return id === "view" ? (query ?? "") : id;
}
