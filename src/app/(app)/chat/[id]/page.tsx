import { Suspense } from "react";
import { appOnlyParams } from "@/lib/app-params";
import { ChatView } from "./chat-view";

export const generateStaticParams = appOnlyParams;

export default function ChatPage() {
  return <Suspense><ChatView /></Suspense>;
}
