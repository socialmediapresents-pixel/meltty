import { Suspense } from "react";
import { appOnlyParams } from "@/lib/app-params";
import { ThreadView } from "./thread-view";

export const generateStaticParams = appOnlyParams;

export default function ThreadPage() {
  return <Suspense><ThreadView /></Suspense>;
}
