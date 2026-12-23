import { Bird, Cat, Cloud, Clover, Coffee, Cookie, Dog, Fish, Flower2, Leaf, Moon, Rabbit, Snail, Squirrel, Sun, Turtle, type LucideIcon } from "lucide-react";
import { AVATARS, AVATAR_IDS, type AvatarId } from "@/lib/constants";

const ICONS: Record<AvatarId, LucideIcon> = {
  cat: Cat, dog: Dog, bird: Bird, fish: Fish, rabbit: Rabbit, squirrel: Squirrel, turtle: Turtle, snail: Snail,
  flower: Flower2, leaf: Leaf, clover: Clover, moon: Moon, sun: Sun, cloud: Cloud, cookie: Cookie, coffee: Coffee,
};
const COLORS = ["bg-[#fde3ee] text-[#a81f5b]", "bg-[#e9e0fd] text-[#5b28b8]", "bg-[#dcebfb] text-[#1f5a94]", "bg-[#fdeccf] text-[#86520a]", "bg-[#dcf2e6] text-[#1d6a48]"];

export function Avatar({ id, photo, className = "size-12" }: { id: AvatarId; photo?: string | null; className?: string }) {
  if (photo) return <span role="img" aria-label="写真のアイコン" className={`block shrink-0 rounded-full bg-lilac bg-cover bg-center ${className}`} style={{ backgroundImage: `url("${photo}")` }} />;
  const Icon = ICONS[id];
  return <span role="img" aria-label={`${AVATARS[id]}のアイコン`} className={`grid shrink-0 place-items-center rounded-full ${COLORS[AVATAR_IDS.indexOf(id) % COLORS.length]} ${className}`}><Icon aria-hidden className="size-[55%]" strokeWidth={1.7} /></span>;
}
