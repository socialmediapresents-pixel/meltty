import Image, { type StaticImageData } from "next/image";
import { useId } from "react";
import female1 from "@/assets/female-1.webp";
import female2 from "@/assets/female-2.webp";
import female3 from "@/assets/female-3.webp";
import female4 from "@/assets/female-4.webp";
import female5 from "@/assets/female-5.webp";
import female6 from "@/assets/female-6.webp";
import male1 from "@/assets/male-1.webp";
import male2 from "@/assets/male-2.webp";
import male3 from "@/assets/male-3.webp";
import male4 from "@/assets/male-4.webp";
import male5 from "@/assets/male-5.webp";
import male6 from "@/assets/male-6.webp";
import { seededRandom } from "@/lib/hash";
import { Portrait } from "./portrait";

/** AI で作った架空の人物の写真。demo:photo:<名前> で参照する。増やすときはここに足す */
const AI_PHOTOS: Record<string, StaticImageData> = {
  "female-1": female1, "female-2": female2, "female-3": female3, "female-4": female4, "female-5": female5, "female-6": female6,
  "male-1": male1, "male-2": male2, "male-3": male3, "male-4": male4, "male-5": male5, "male-6": male6,
};

/** プロフィール編集で選べる AI 写真 */
export function aiPhotoSources(gender: string): string[] {
  return Object.keys(AI_PHOTOS).filter((name) => name.startsWith(`${gender}-`)).map((name) => `demo:photo:${name}`);
}

/**
 * 写真の表示。試作品では demo: で始まる値から AI 写真かイラストを表示する。
 * 本番で画像 URL を保存するようになったら、ここに画像表示を足すだけでよい。
 */
export function Photo({ src, alt = "", className = "" }: { src: string | undefined; alt?: string; className?: string }) {
  const [, type = "portrait", variant = "female", seed = "0", age = "30"] = (src ?? "").split(":");
  const photo = type === "photo" ? AI_PHOTOS[variant] : undefined;
  if (photo) {
    // 入口の認証が画像の変換処理を止めないよう、変換せずそのまま配信する
    return <Image src={photo} alt={alt} unoptimized loading="eager" draggable={false} className={`pointer-events-none block h-full w-full object-cover object-[50%_30%] select-none ${className}`} />;
  }
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} {...(alt ? { role: "img", "aria-label": alt } : { "aria-hidden": true })}>
      {type === "scene" ? <Scene variant={variant} seed={seed} /> : <Portrait female={variant === "female"} seed={seed} age={Number(age)} />}
    </svg>
  );
}

const SCENE_COLORS: Record<string, [string, string]> = {
  sea: ["#fbd9e2", "#b9d4f2"], mountain: ["#e5e0fb", "#fbe6e4"], cafe: ["#f7e6da", "#ecd3cf"],
  city: ["#fde0e8", "#cdbdf0"], flower: ["#fdeef4", "#e9e0fb"], night: ["#4a3b7c", "#c06a9c"],
};

function Scene({ variant, seed }: { variant: string; seed: string }) {
  const id = useId();
  const random = seededRandom(`scene-${variant}-${seed}`);
  const [top, bottom] = SCENE_COLORS[variant] ?? (["#fde3ee", "#e6dcfb"] as const);
  const spots = Array.from({ length: 14 }, () => ({ x: random() * 300, y: random(), r: random() }));
  return (
    <>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient></defs>
      <rect width="300" height="400" fill={`url(#${id})`} />
      {variant === "sea" && <><circle cx={90 + random() * 120} cy="150" r="34" fill="#fff" opacity="0.85" /><rect y="210" width="300" height="190" fill="#7da7d6" /><path d="M0 250 q75 -16 150 0 t150 0 V400 H0Z" fill="#8fb8df" /><path d="M0 310 q75 -18 150 0 t150 0 V400 H0Z" fill="#b3d2ea" /><path d="M0 352 q75 -16 150 0 t150 0 V400 H0Z" fill="#f6e4d4" /></>}
      {variant === "mountain" && <><circle cx="220" cy="96" r="26" fill="#fff" opacity="0.8" /><path d="M-20 300 L90 140 L190 300Z" fill="#a99bd3" /><path d="M90 140 L68 172 L88 166 L104 176 L112 172Z" fill="#fff" opacity="0.9" /><path d="M90 320 L210 176 L330 320Z" fill="#8b7dbd" /><path d="M0 300 q150 -50 300 10 V400 H0Z" fill="#7fa79a" /><path d="M0 344 q150 -30 300 16 V400 H0Z" fill="#9cc0b0" /></>}
      {variant === "cafe" && <><rect x="40" y="50" width="220" height="170" rx="8" fill="#fff" opacity="0.62" /><path d="M150 50 V220 M40 134 H260" stroke="#d9b9ae" strokeWidth="5" /><rect y="292" width="300" height="108" fill="#b98973" /><ellipse cx="150" cy="306" rx="76" ry="13" fill="#fff" /><path d="M108 240 H188 C188 286 170 302 148 302 C126 302 108 286 108 240Z" fill="#fff" /><path d="M188 252 q24 0 18 20 q-6 14 -26 10" fill="none" stroke="#fff" strokeWidth="7" /><ellipse cx="148" cy="241" rx="40" ry="8" fill="#8a5a48" /><path d="M136 222 q-8 -14 0 -26 M158 222 q-8 -14 0 -26" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.8" /></>}
      {(variant === "city" || variant === "night") && <>{Array.from({ length: 9 }, (_, i) => { const h = 90 + random() * 150; return <g key={i}><rect x={i * 36 - 8} y={400 - h} width="33" height={h} fill={variant === "night" ? "#2f2658" : "#8f80c4"} opacity={0.72 + random() * 0.28} />{Array.from({ length: 5 }, (_, j) => <rect key={j} x={i * 36 - 1 + (j % 2) * 12} y={400 - h + 14 + j * 18} width="6" height="8" fill="#ffe7b8" opacity={random() > 0.4 ? 0.9 : 0.15} />)}</g>; })}<circle cx="224" cy="84" r="24" fill="#fff" opacity="0.85" />{variant === "night" && spots.map((s, i) => <circle key={i} cx={s.x} cy={s.y * 150} r={0.8 + s.r * 1.6} fill="#fff" />)}</>}
      {variant === "flower" && spots.slice(0, 11).map((s, i) => <g key={i} transform={`translate(${s.x} ${70 + s.y * 290}) scale(${0.7 + s.r})`}><path d="M0 0 q4 40 -2 90" stroke="#8fb39f" strokeWidth="3" fill="none" />{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-13" rx="9" ry="14" fill={i % 3 ? "#ec9dbb" : "#b7a0e6"} opacity="0.9" transform={`rotate(${a})`} />)}<circle r="6" fill="#fbe3a4" /></g>)}
    </>
  );
}
