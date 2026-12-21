export interface PreviewConfig {
  user: string | undefined;
  password: string | undefined;
  /** Vercel など外部のサーバーで動いているか */
  hosted: boolean;
}

/** 認証情報が片方でも欠けた状態で外部に置かれたら、公開せずに閉じる */
export function checkPreviewAccess(authorization: string | null, config: PreviewConfig): "allow" | "locked" | "denied" {
  const { user, password, hosted } = config;
  if (!user || !password) return hosted || user || password ? "locked" : "allow";
  if (!authorization?.startsWith("Basic ")) return "denied";
  let decoded = "";
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(authorization.slice(6)), (c) => c.charCodeAt(0)));
  } catch {
    return "denied";
  }
  return decoded === `${user}:${password}` ? "allow" : "denied";
}
