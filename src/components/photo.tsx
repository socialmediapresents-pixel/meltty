import { useId } from "react";
import { seededRandom } from "@/lib/hash";

const SKIES = [["#fde3ee", "#e6dcfb"], ["#e3ecfd", "#f6e3f4"], ["#fdeadf", "#f7dcea"], ["#e2f1ee", "#e7e2fa"], ["#efe6fb", "#fbe4ec"], ["#f3ecdf", "#eedff0"]];
const SKINS = ["#f7dcc9", "#f3d0b8", "#f9e2d3", "#ecc4a8"];
const HAIRS = ["#2f2530", "#4a332f", "#6b4536", "#3b3040", "#7d5a45"];
const CLOTHES = ["#ffffff", "#8d7bc4", "#e58fb0", "#4c5a7d", "#c9b7a5", "#6f9c93", "#3d3548", "#f1d9a8"];
const pick = <T,>(items: T[], r: number) => items[Math.floor(r * items.length)] as T;

/**
 * 写真の表示。試作品では demo: で始まる値からイラストを描く。
 * 本番で画像 URL を保存するようになったら、ここに画像表示を足すだけでよい。
 */
export function Photo({ src, alt = "", className = "" }: { src: string | undefined; alt?: string; className?: string }) {
  const [, type = "portrait", variant = "female", seed = "0"] = (src ?? "").split(":");
  return (
    <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} {...(alt ? { role: "img", "aria-label": alt } : { "aria-hidden": true })}>
      {type === "scene" ? <Scene variant={variant} seed={seed} /> : <Portrait female={variant === "female"} seed={seed} />}
    </svg>
  );
}

function Portrait({ female, seed }: { female: boolean; seed: string }) {
  const id = useId();
  const random = seededRandom(`face-${female}-${seed}`);
  const [top, bottom] = pick(SKIES, random()) as [string, string];
  const skin = pick(SKINS, random());
  const hair = pick(HAIRS, random());
  const cloth = pick(CLOTHES, random());
  const style = Math.floor(random() * 4);
  const collar = Math.floor(random() * 3);
  const smile = random() > 0.45;
  const glasses = random() > 0.84;
  const tilt = (random() - 0.5) * 7;
  const lights = Array.from({ length: 6 }, () => ({ x: random() * 300, y: random() * 260, r: 16 + random() * 46 }));
  return (
    <>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0.5" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
        <linearGradient id={`${id}h`} x1="0.2" y1="0" x2="0.8" y2="1"><stop stopColor={hair} stopOpacity="0.86" /><stop offset="0.45" stopColor={hair} /></linearGradient>
      </defs>
      <rect width="300" height="400" fill={`url(#${id}s)`} />
      {lights.map((l, i) => <circle key={i} cx={l.x} cy={l.y} r={l.r} fill="#fff" opacity="0.28" />)}
      <g transform={`rotate(${tilt} 150 260)`}>
        {female && style !== 2 && (
          <path fill={hair} d={[
            "M88 176 C74 88 226 88 212 176 C218 232 232 268 224 322 C190 340 110 340 76 322 C68 268 82 232 88 176Z",
            "M88 176 C74 88 226 88 212 176 C218 214 216 236 208 252 C180 262 120 262 92 252 C84 236 82 214 88 176Z",
            "",
            "M86 176 C70 86 230 86 214 176 C236 206 214 232 234 262 C214 288 232 306 212 326 L88 326 C68 306 86 288 66 262 C86 232 64 206 86 176Z",
          ][style]} />
        )}
        {female && style === 2 && <circle cx="150" cy="86" r="27" fill={hair} />}
        <path fill={cloth} d="M34 412 C36 338 74 312 122 300 L178 300 C226 312 264 338 266 412Z" />
        <path fill={skin} d="M128 240 L128 296 C130 322 170 322 172 296 L172 240Z" />
        <path fill="#5a2c3c" opacity="0.1" d="M128 262 C140 278 162 276 172 258 L172 272 C160 290 138 288 128 276Z" />
        {collar === 1 && <path fill="#fff" opacity="0.92" d="M120 298 L150 334 L132 348 L108 304Z M180 298 L150 334 L168 348 L192 304Z" />}
        {collar === 2 && <path fill={skin} d="M126 298 L150 340 L174 298Z" />}
        <circle cx="96" cy="196" r="10" fill={skin} /><circle cx="204" cy="196" r="10" fill={skin} />
        <path fill={skin} d="M96 180 C96 118 204 118 204 180 C204 228 178 262 150 262 C122 262 96 228 96 180Z" />
        <path fill={`url(#${id}h)`} d={female
          ? ["M90 190 C84 100 216 100 210 190 C202 168 190 150 166 138 C148 158 118 166 104 170 C98 176 94 182 90 190Z",
             "M90 192 C84 98 216 98 210 192 C206 176 202 168 198 164 C170 170 130 170 102 164 C98 168 94 176 90 192Z",
             "M91 186 C86 98 214 98 209 186 C200 160 180 142 150 140 C120 142 100 160 91 186Z",
             "M88 190 C82 98 218 98 212 190 C206 168 184 152 142 138 C134 156 108 164 100 172 C94 178 90 184 88 190Z"][style]
          : ["M92 184 C80 96 220 92 208 184 C206 166 200 156 194 150 C166 156 134 152 116 142 C104 154 96 166 92 184Z",
             "M92 184 C78 104 134 82 172 98 C214 102 214 150 208 184 C204 168 200 158 192 148 C160 152 126 146 110 158 C100 164 96 172 92 184Z",
             "M92 182 C80 130 96 112 112 104 L122 92 L138 98 L152 86 L166 97 L184 92 L190 106 C212 116 216 142 208 182 C204 166 198 154 190 148 L172 156 L156 146 L138 156 L122 146 L106 156 C98 164 94 172 92 182Z",
             "M90 182 C78 156 90 134 98 128 C96 108 118 100 128 104 C138 88 162 90 168 100 C188 94 204 110 200 124 C214 136 218 160 210 182 C204 164 198 158 190 154 C180 162 168 156 162 152 C150 162 138 156 132 150 C120 160 110 158 106 158 C98 164 94 172 90 182Z"][style]} />
        <g fill="none" stroke={hair} strokeWidth="3" strokeLinecap="round" opacity="0.72">
          <path d={female ? "M114 178 q12 -6 22 -1 M164 177 q12 -5 22 1" : "M112 178 q12 -6 25 0 M163 178 q12 -6 25 0"} strokeWidth={female ? 2.4 : 4} />
        </g>
        {smile
          ? <path d="M116 197 q10 -9 20 0 M164 197 q10 -9 20 0" fill="none" stroke="#35262f" strokeWidth="3.4" strokeLinecap="round" />
          : <g fill="#35262f"><ellipse cx="126" cy="196" rx="5" ry="6.4" /><ellipse cx="174" cy="196" rx="5" ry="6.4" /><circle cx="128" cy="193.6" r="1.7" fill="#fff" /><circle cx="176" cy="193.6" r="1.7" fill="#fff" /></g>}
        {glasses && <g fill="none" stroke="#4b3f55" strokeWidth="2.6"><circle cx="126" cy="196" r="16" /><circle cx="174" cy="196" r="16" /><path d="M142 194 q8 -5 16 0" /></g>}
        <g fill="#ee8fa6" opacity="0.34"><ellipse cx="112" cy="217" rx="11" ry="6.5" /><ellipse cx="188" cy="217" rx="11" ry="6.5" /></g>
        <path d="M150 204 q4 10 -2 13" fill="none" stroke="#b9775f" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
        <path d={smile ? "M136 230 q14 13 28 0" : "M139 232 q11 7 22 0"} fill="none" stroke={female ? "#cf5d76" : "#a8604f"} strokeWidth="3.4" strokeLinecap="round" />
      </g>
    </>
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
