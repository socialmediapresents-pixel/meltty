import { Suspense } from "react";
import { appOnlyParams } from "@/lib/app-params";
import { AdView } from "./ad-view";

export const generateStaticParams = appOnlyParams;

export default function AdPage() {
  return <Suspense><AdView /></Suspense>;
}
