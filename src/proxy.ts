import { NextResponse, type NextRequest } from "next/server";
import { checkPreviewAccess, isLogo } from "./lib/preview-access";

/** 本番のサイトは開き、Vercel の試し用の版だけを閉じる。ローカルではそのまま通す。登録の受付は、サーバー側の registration で開け閉めする */
export function proxy(request: NextRequest) {
  if (process.env.VERCEL_ENV === "production") return NextResponse.next();
  const access = checkPreviewAccess(request.headers.get("authorization"), {
    user: process.env.PREVIEW_USER,
    password: process.env.PREVIEW_PASSWORD,
    hosted: Boolean(process.env.VERCEL),
  });
  if (access === "allow") return NextResponse.next();
  if (access === "denied" && isLogo(request.nextUrl.pathname)) return NextResponse.next();
  if (access === "locked") return new NextResponse("Koiro preview is locked: PREVIEW_USER and PREVIEW_PASSWORD are not set.", { status: 503 });
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Koiro preview", charset="UTF-8"' },
  });
}
