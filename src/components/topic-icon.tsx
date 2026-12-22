import { BookOpen, BriefcaseBusiness, Clapperboard, Gamepad2, MessagesSquare, Music, PawPrint, Plane, Trophy, Utensils, type LucideIcon } from "lucide-react";
import type { TopicId } from "@/lib/constants";

const ICONS: Record<TopicId, LucideIcon> = {
  chat: MessagesSquare, movie: Clapperboard, music: Music, food: Utensils, game: Gamepad2,
  book: BookOpen, pet: PawPrint, travel: Plane, sports: Trophy, work: BriefcaseBusiness,
};

export function TopicIcon({ topic, className = "size-5" }: { topic: TopicId; className?: string }) {
  const Icon = ICONS[topic];
  return <Icon aria-hidden className={className} strokeWidth={1.7} />;
}
