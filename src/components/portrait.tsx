import { useId } from "react";
import { seededRandom } from "@/lib/hash";

/** 選択画面に並べる見本の数。"look-0" から順に髪型と服装が変わる */
export const LOOK_COUNT = 12;

const pick = <T,>(items: readonly T[], r: number) => items[Math.floor(r * items.length)] as T;

const BACKDROPS = [["#fff0f4", "#f3cfe0"], ["#fdf3ea", "#f1d3c8"], ["#f3effd", "#d3c6f0"], ["#eef6f4", "#c9dfdc"], ["#eef3fc", "#c8d5ee"]] as const;
const BACKDROPS_M = [["#e9e6ee", "#a9a3bd"], ["#efe6dc", "#b9a08d"], ["#e2e8ee", "#93a5b8"], ["#ece4ea", "#a58ea6"], ["#e4eae6", "#94a89f"]] as const;

interface Tone { skin: string; shade: string; lip: string }
const TONES: readonly Tone[] = [
  { skin: "#fde6da", shade: "#f2c3b1", lip: "#df6f82" },
  { skin: "#fbdcca", shade: "#ebb59e", lip: "#d9626f" },
  { skin: "#f6d2ba", shade: "#e0a88a", lip: "#cc5d62" },
];
const TONES_M: readonly Tone[] = [
  { skin: "#f3cfb5", shade: "#d9a587", lip: "#b8705f" },
  { skin: "#e9bf9f", shade: "#c99473", lip: "#a8604f" },
  { skin: "#dcac89", shade: "#b78461", lip: "#955243" },
];

interface HairColor { base: string; dark: string; light: string }
const HAIR: readonly HairColor[] = [
  { base: "#3a2a2c", dark: "#231719", light: "#7a5a58" },
  { base: "#6b4333", dark: "#452a20", light: "#b27d60" },
  { base: "#8d5b41", dark: "#613b29", light: "#d3a07c" },
  { base: "#a8745a", dark: "#784d39", light: "#e6bb9d" },
];
const HAIR_M: readonly HairColor[] = [
  { base: "#2b2527", dark: "#171315", light: "#5d5355" },
  { base: "#46332b", dark: "#2b1e19", light: "#7f6354" },
];
const HAIR_GREY: HairColor = { base: "#8b8a92", dark: "#5e5d66", light: "#d3d2d9" };

/** 架空の会員の似顔絵。seed が同じなら同じ顔になる */
export function Portrait({ female, seed, age }: { female: boolean; seed: string; age: number }) {
  return female ? <Woman seed={seed} /> : <Man seed={seed} age={age} />;
}

function Backdrop({ id, colors, random }: { id: string; colors: readonly [string, string]; random: () => number }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}bg`} x1="0.1" y1="0" x2="0.7" y2="1"><stop stopColor={colors[0]} /><stop offset="1" stopColor={colors[1]} /></linearGradient>
      </defs>
      <rect width="300" height="400" fill={`url(#${id}bg)`} />
      {Array.from({ length: 9 }, (_, i) => <circle key={i} cx={random() * 300} cy={random() * 300} r={8 + random() * 34} fill="#fff" opacity={0.14 + random() * 0.24} />)}
    </>
  );
}

// ---- 女性 ----

function Woman({ seed }: { seed: string }) {
  const id = useId();
  const random = seededRandom(`woman-${seed}`);
  const look = seed.startsWith("look-") ? Number(seed.slice(5)) : Math.floor(random() * LOOK_COUNT);
  const hairStyle = look % 6;
  const outfit = Math.floor(look / 2 + look / 6) % 4;
  const tone = pick(TONES, random());
  const hair = seed.startsWith("look-") ? (HAIR[(look * 3 + 1) % 4] as HairColor) : pick(HAIR, random());
  const iris = pick(["#7a4a35", "#5b3a30", "#8a5a3c"], random());
  const cloth = pick([["#ffffff", "#e6dfee"], ["#f6c9d6", "#dd9db2"], ["#cfc1ec", "#a896d2"], ["#f7e6cf", "#dcc3a0"], ["#bcd6e6", "#90b3c9"]], random());
  const wink = look % 5 === 3;
  const accessory = (look * 5 + 2) % 6;
  const tilt = (random() - 0.5) * 9;
  const h = `url(#${id}h)`;
  return (
    <>
      <Backdrop id={id} colors={pick(BACKDROPS, random())} random={random} />
      <defs>
        <linearGradient id={`${id}h`} x1="0.15" y1="0" x2="0.8" y2="1"><stop stopColor={hair.light} /><stop offset="0.32" stopColor={hair.base} /><stop offset="1" stopColor={hair.dark} /></linearGradient>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0.4" y2="1"><stop stopColor={cloth[0]} /><stop offset="1" stopColor={cloth[1]} /></linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#2c1a18" /><stop offset="0.55" stopColor={iris} /><stop offset="1" stopColor="#d29a72" /></linearGradient>
        <radialGradient id={`${id}b`}><stop stopColor="#f58ba0" stopOpacity="0.62" /><stop offset="1" stopColor="#f58ba0" stopOpacity="0" /></radialGradient>
      </defs>
      <g transform={`rotate(${tilt} 150 300)`}>
        <WomanHairBack style={hairStyle} fill={h} dark={hair.dark} />
        <path fill={tone.skin} d="M132 238 L131 288 C122 298 108 303 98 309 L150 372 L202 309 C192 303 178 298 169 288 L168 238Z" />
        <path fill={tone.shade} opacity="0.75" d="M132 250 C142 270 160 270 168 250 L168 266 C158 288 142 288 132 272Z" />
        <WomanOutfit kind={outfit} fill={`url(#${id}c)`} shade={cloth[1] as string} />
        <path fill={tone.skin} d="M99 176 C96 214 116 247 141 261 Q150 265 159 261 C184 247 204 214 201 176 C201 112 99 112 99 176Z" />
        <ellipse cx="117" cy="216" rx="20" ry="13" fill={`url(#${id}b)`} />
        <ellipse cx="183" cy="216" rx="20" ry="13" fill={`url(#${id}b)`} />
        <path d="M112 170 q13 -8 26 -3 M162 167 q13 -5 26 3" fill="none" stroke={hair.base} strokeWidth="3" strokeLinecap="round" opacity="0.8" />
        <WomanEye x={126} side={1} iris={`url(#${id}i)`} closed={wink} />
        <WomanEye x={174} side={-1} iris={`url(#${id}i)`} closed={wink} />
        <path d="M148 218 q3 3 5 0" fill="none" stroke={tone.shade} strokeWidth="2.6" strokeLinecap="round" />
        {look % 3 === 1 ? (
          <>
            <path d="M136 231 Q150 236 164 231 Q160 247 150 247 Q140 247 136 231Z" fill="#a83c50" />
            <path d="M139 233.5 Q150 237 161 233.5 L159.5 237 Q150 240 140.5 237Z" fill="#fff" />
            <path d="M136 231 Q150 236 164 231" fill="none" stroke={tone.lip} strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : (
          <>
            <path d="M138 233 Q145 229 150 232 Q155 229 162 233 Q150 245 138 233Z" fill={tone.lip} />
            <path d="M136 232.5 Q150 239 164 232.5" fill="none" stroke="#a4404f" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M146 239 q4 1.5 8 0" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          </>
        )}
        <WomanHairFront style={hairStyle} fill={h} light={hair.light} dark={hair.dark} />
        {accessory < 2 && hairStyle !== 1 && hairStyle !== 5 && <g fill="#fff" stroke="#e3cdb0" strokeWidth="1"><circle cx="99" cy="222" r="4.5" /><circle cx="201" cy="222" r="4.5" /></g>}
        {accessory === 2 && <g transform="translate(204 128) rotate(18)"><path d="M0 0 C-22 -18 -24 14 0 2 C24 14 22 -18 0 0Z" fill="#ef7fa2" /><path d="M-2 4 L-10 24 L-3 20 Z M2 4 L10 24 L3 20Z" fill="#dc6189" /><circle r="4.5" fill="#dc6189" /></g>}
        {accessory === 3 && <g transform="translate(98 134)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cy="-8" rx="5.5" ry="8" fill="#fff" stroke="#f3c9d8" strokeWidth="0.8" transform={`rotate(${a})`} />)}<circle r="4" fill="#f6cf72" /></g>}
      </g>
    </>
  );
}

function WomanEye({ x, side, iris, closed }: { x: number; side: 1 | -1; iris: string; closed: boolean }) {
  return (
    <g transform={`translate(${x} 193) scale(${side * 1.12} 1.12)`}>
      {closed ? (
        <path d="M-14 1 Q-2 -11 11 2 M-14 1 l-5 -1 M-11 -3 l-4 -4" fill="none" stroke="#3a2226" strokeWidth="3.2" strokeLinecap="round" />
      ) : (
        <>
          <path d="M-14 1 C-9 -13 6 -13 12 2 C6 10 -8 11 -14 1Z" fill="#fff" />
          <ellipse cx="-0.5" cy="-0.5" rx="8" ry="9.2" fill={iris} />
          <ellipse cx="-0.5" cy="-1" rx="3.6" ry="4.4" fill="#1d1112" />
          <circle cx={side * 3 - 0.5} cy="-4.5" r="2.9" fill="#fff" />
          <circle cx={side * -3 - 0.5} cy="4" r="1.5" fill="#fff" opacity="0.85" />
          <path d="M-14 1 C-9 -14 6 -14 12 2 C5 -8 -7 -8 -14 1Z" fill="#3a2226" />
          <path d="M-13 0 L-20 -4 L-12 -4.500Z M-10 -5 L-15 -10 L-7 -8Z" fill="#3a2226" />
          <path d="M-9 8.5 Q0 11.5 8 7.5" fill="none" stroke="#b97868" strokeWidth="1.2" strokeLinecap="round" />
        </>
      )}
      <path d="M-11 -12 Q0 -18 10 -10" fill="none" stroke="#c98f7d" strokeWidth="1.3" strokeLinecap="round" />
    </g>
  );
}

const WOMAN_BACK = [
  // 0 ゆるふわロング 1 ボブ 2 お団子 3 ストレート 4 ポニーテール 5 ミディアムウェーブ
  "M150 92 C74 90 80 176 84 208 C70 236 88 258 74 286 C62 312 84 338 104 340 L196 340 C216 338 238 312 226 286 C212 258 230 236 216 208 C220 176 226 90 150 92Z",
  "M150 92 C76 92 80 166 80 206 C78 238 88 256 108 262 L192 262 C212 256 222 238 220 206 C220 166 224 92 150 92Z",
  "M150 94 C82 94 84 170 92 212 L208 212 C216 170 218 94 150 94Z",
  "M150 92 C76 92 82 176 82 220 L78 336 C100 346 122 344 128 336 L172 336 C178 344 200 346 222 336 L218 220 C218 176 224 92 150 92Z",
  "M150 94 C82 94 84 170 92 212 L208 212 C216 170 218 94 150 94Z",
  "M150 92 C74 92 80 172 82 204 C66 226 82 246 74 266 C74 292 104 300 118 290 L182 290 C196 300 226 292 226 266 C218 246 234 226 218 204 C220 172 226 92 150 92Z",
];

function WomanHairBack({ style, fill, dark }: { style: number; fill: string; dark: string }) {
  return (
    <>
      {style === 2 && <g><circle cx="150" cy="80" r="29" fill={fill} /><path d="M128 74 q20 -18 44 2 M130 88 q22 -14 40 2" fill="none" stroke={dark} strokeWidth="1.8" opacity="0.5" /></g>}
      {style === 4 && <g><path d="M196 122 C246 112 262 170 246 214 C236 246 250 264 236 292 C222 268 212 250 214 216 C214 180 206 158 188 146Z" fill={fill} /><path d="M206 134 C238 144 238 190 230 226 C226 246 234 260 232 276" fill="none" stroke={dark} strokeWidth="1.8" opacity="0.5" /></g>}
      <path d={WOMAN_BACK[style]} fill={fill} />
      {(style === 0 || style === 3) && <path d="M94 210 C100 250 96 280 104 318 L196 318 C204 280 200 250 206 210Z" fill={dark} opacity="0.42" />}
    </>
  );
}

const WOMAN_FRONT = [
  "M91 200 C82 100 130 94 152 96 C214 96 218 158 209 202 C206 176 194 158 172 134 C156 156 120 160 106 170 C98 178 94 188 91 200Z",
  "M88 214 C76 98 132 92 152 94 C222 96 222 164 212 214 C206 198 204 184 202 168 C188 172 176 172 168 166 C160 174 146 174 138 167 C128 175 112 174 100 168 C98 186 96 200 88 214Z",
  "M93 190 C86 102 134 96 150 96 C168 96 216 104 207 190 C204 174 200 164 190 156 C180 164 166 162 158 152 C144 166 122 166 112 158 C100 164 96 176 93 190Z",
  "M90 212 C80 100 132 94 151 95 C220 97 220 160 210 212 C206 190 204 178 201 166 C184 170 166 171 150 171 C134 171 116 170 99 166 C97 180 95 194 90 212Z",
  "M93 194 C84 100 134 94 152 95 C212 97 216 150 207 194 C202 172 192 156 160 138 C146 160 116 160 104 174 C98 180 95 186 93 194Z",
  "M88 204 C80 98 134 94 150 95 C220 97 220 156 212 204 C208 176 190 156 151 130 C112 156 94 176 88 204Z",
];

function WomanHairFront({ style, fill, light, dark }: { style: number; fill: string; light: string; dark: string }) {
  return (
    <>
      <path d={WOMAN_FRONT[style]} fill={fill} />
      {(style === 0 || style === 5) && <path d="M91 184 C82 214 98 236 88 268 C78 244 74 212 88 172Z M209 184 C218 214 202 236 212 268 C222 244 226 212 212 172Z" fill={fill} />}
      {(style === 2 || style === 4) && <path d="M94 180 C88 206 94 226 91 244 C82 222 82 198 91 172Z M206 180 C212 206 206 226 209 244 C218 222 218 198 209 172Z" fill={fill} />}
      <path d="M108 128 C124 112 142 108 156 109 M176 114 C188 120 196 130 200 142" fill="none" stroke={light} strokeWidth="6" strokeLinecap="round" opacity="0.5" />
      <path d="M104 150 C112 130 126 118 142 112 M118 154 C124 136 136 124 152 116 M196 158 C192 140 182 126 168 118" fill="none" stroke={dark} strokeWidth="1.5" strokeLinecap="round" opacity="0.38" />
    </>
  );
}

function WomanOutfit({ kind, fill, shade }: { kind: number; fill: string; shade: string }) {
  const body = "M28 412 C30 350 58 324 100 306 C112 326 130 336 150 336 C170 336 188 326 200 306 C242 324 270 350 272 412Z";
  return (
    <g>
      <path d={body} fill={fill} />
      {kind === 0 && <g><path d="M100 305 C94 322 112 344 146 342 C130 334 116 322 110 303Z M200 305 C206 322 188 344 154 342 C170 334 184 322 190 303Z" fill="#fff" stroke={shade} strokeWidth="1.2" /><path d="M150 344 C132 332 128 356 150 348 C172 356 168 332 150 344Z M147 350 L138 384 L150 376 L162 384 L153 350Z" fill="#8a5f9e" /></g>}
      {kind === 1 && <g fill="none" stroke={shade} strokeWidth="2" opacity="0.7">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={`M${66 + i * 24} ${i === 0 || i === 7 ? 342 : 350} V412`} />)}<path d="M98 312 C112 336 130 345 150 345 C170 345 188 336 202 312" strokeWidth="5" /></g>}
      {kind === 2 && <g><path d="M98 307 C86 340 104 390 112 412 L28 412 C30 350 58 324 98 307Z M202 307 C214 340 196 390 188 412 L272 412 C270 350 242 324 202 307Z" fill={shade} /><circle cx="150" cy="368" r="3" fill={shade} /><circle cx="150" cy="392" r="3" fill={shade} /></g>}
      {kind === 3 && <g><path d="M100 306 C112 326 130 336 150 336 C170 336 188 326 200 306" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="1 8" strokeLinecap="round" /><path d="M116 304 Q150 338 184 304" fill="none" stroke="#e2b873" strokeWidth="1.5" /><circle cx="150" cy="322" r="3.6" fill="#f1cf8e" /></g>}
    </g>
  );
}

// ---- 男性 ----

function Man({ seed, age }: { seed: string; age: number }) {
  const id = useId();
  const random = seededRandom(`man-${seed}`);
  const sample = seed.startsWith("look-");
  const look = sample ? Number(seed.slice(5)) : Math.floor(random() * LOOK_COUNT);
  const hairStyle = look % 5;
  const outfit = (look + Math.floor(look / 4)) % 4;
  const tone = pick(TONES_M, random());
  const grey = sample ? look % 4 === 2 : age >= 42 && random() < 0.6;
  const hair = grey ? HAIR_GREY : pick(HAIR_M, random());
  // 0=なし 1=無精ひげ 2=口ひげとあごひげ 3=整えたフルひげ
  const beard = sample ? ([1, 3, 2, 0, 1, 2, 3, 1, 0, 3, 2, 1][look] as number) : pick([0, 0, 1, 1, 2, 3], random());
  const glasses = look % 6 === 4;
  const jacket = pick([["#3c4663", "#262d44"], ["#4b4750", "#2e2b33"], ["#6a5344", "#463529"], ["#3f5750", "#283b36"]], random());
  const tilt = (random() - 0.5) * 6;
  const h = `url(#${id}h)`;
  return (
    <>
      <Backdrop id={id} colors={pick(BACKDROPS_M, random())} random={random} />
      <defs>
        <linearGradient id={`${id}h`} x1="0.15" y1="0" x2="0.8" y2="1"><stop stopColor={hair.light} /><stop offset="0.4" stopColor={hair.base} /><stop offset="1" stopColor={hair.dark} /></linearGradient>
        <linearGradient id={`${id}j`} x1="0" y1="0" x2="0.5" y2="1"><stop stopColor={jacket[0]} /><stop offset="1" stopColor={jacket[1]} /></linearGradient>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="0"><stop stopColor={tone.skin} /><stop offset="0.62" stopColor={tone.skin} /><stop offset="1" stopColor={tone.shade} /></linearGradient>
        <clipPath id={`${id}k`}><path d={MAN_FACE} /></clipPath>
      </defs>
      <g transform={`rotate(${tilt} 150 300)`}>
        <path fill={tone.skin} d="M122 236 L121 292 L92 312 L150 372 L208 312 L179 292 L178 236Z" />
        <path fill={tone.shade} opacity="0.8" d="M122 252 C134 278 164 280 178 252 L178 276 C164 298 136 298 122 278Z" />
        <ManOutfit kind={outfit} fill={`url(#${id}j)`} dark={jacket[1] as string} random={random} />
        <path fill={tone.skin} d="M100 178 C88 172 86 196 94 208 C98 214 102 212 103 206Z" /><path fill={tone.shade} d="M200 178 C212 172 214 196 206 208 C202 214 198 212 197 206Z" />
        <path fill={h} d="M98 192 C88 120 118 98 150 98 C182 98 212 120 202 192 L196 168 L104 168Z" />
        <path fill={`url(#${id}f)`} d={MAN_FACE} />
        <g clipPath={`url(#${id}k)`}>
          {beard === 1 && <path fill={hair.dark} opacity="0.2" d={BEARD_FULL} />}
          {beard === 3 && <path fill={h} opacity="0.95" d={BEARD_FULL} />}
        </g>
        {beard === 2 && <path fill={h} d="M133 238 C133 266 140 274 150 274 C160 274 167 266 167 238 C163 250 158 253 150 253 C142 253 137 250 133 238Z" />}
        {beard >= 2 && <path fill={h} d="M150 230 C142 226 132 230 127 240 C136 238 144 238 150 236 C156 238 164 238 173 240 C168 230 158 226 150 230Z" />}
        <path d="M138 240 Q150 245 164 237" fill="none" stroke={tone.lip} strokeWidth="3" strokeLinecap="round" />
        {beard < 2 && <path d="M144 249 q6 2 12 0" fill="none" stroke={tone.shade} strokeWidth="2" strokeLinecap="round" />}
        <path d="M153 188 C155 202 160 212 156 217 C152 220 147 219 144 217" fill="none" stroke={tone.shade} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M109 175 C117 167 130 167 140 173 L139 177 C129 173 118 173 110 179Z M191 175 C183 167 170 167 160 173 L161 177 C171 173 182 173 190 179Z" fill={hair.dark} />
        <ManEye x={125} side={1} /><ManEye x={175} side={-1} />
        {(grey || age >= 40) && <path d="M106 192 l-4 -2 M106 197 l-4 1 M194 192 l4 -2 M194 197 l4 1 M126 224 q-5 6 -5 13 M174 224 q5 6 5 13" fill="none" stroke={tone.shade} strokeWidth="1.7" strokeLinecap="round" />}
        {glasses && <g fill="#fff" fillOpacity="0.12" stroke="#2c2630" strokeWidth="3"><rect x="107" y="178" width="36" height="27" rx="10" /><rect x="157" y="178" width="36" height="27" rx="10" /><path d="M143 188 q7 -5 14 0" fill="none" /></g>}
        <path d={MAN_HAIR[hairStyle]} fill={h} />
        <path d={MAN_STRANDS[hairStyle]} fill="none" stroke={hair.light} strokeWidth="2.2" strokeLinecap="round" opacity="0.5" />
      </g>
    </>
  );
}

const MAN_FACE = "M101 164 C100 186 101 206 105 222 C110 244 126 262 139 268 Q150 271 161 268 C174 262 190 244 195 222 C199 206 200 186 199 164 C196 116 104 116 101 164Z";
const BEARD_FULL = "M98 196 C106 208 108 226 122 232 C132 228 140 226 150 228 C160 226 168 228 178 232 C192 226 194 208 202 196 L204 280 L96 280Z M137 238 C141 249 159 249 163 238 C155 236 145 236 137 238Z";

const MAN_HAIR = [
  // 0 オールバック 1 七三分け 2 無造作ショート 3 ツーブロック 4 ゆるいウェーブ
  "M98 182 C82 116 112 84 156 84 C202 84 220 122 202 182 C202 162 196 144 184 134 C164 126 132 126 116 136 C104 146 100 164 98 182Z",
  "M98 184 C82 122 106 88 150 86 C206 82 218 128 202 184 C201 166 198 154 192 146 C168 148 140 144 124 128 C118 146 102 156 98 184Z",
  "M97 184 C82 130 94 104 114 102 L118 90 L134 96 L146 82 L160 93 L178 86 L184 100 C214 108 218 142 203 184 C202 166 198 154 190 146 L176 154 L164 142 L148 154 L134 142 L120 154 L110 150 C102 158 99 170 97 184Z",
  "M100 172 C90 118 112 80 160 82 C206 84 214 124 201 172 C199 158 196 148 190 142 C164 146 134 140 118 130 C108 140 102 156 100 172Z",
  "M97 186 C80 150 90 128 98 122 C96 102 118 92 130 97 C142 82 166 84 174 94 C196 90 212 106 206 122 C218 138 214 164 203 186 C202 168 196 158 188 152 C178 158 166 154 160 144 C150 156 134 156 126 146 C118 158 104 158 97 186Z",
] as const;
const MAN_STRANDS = [
  "M116 124 C124 104 142 94 158 93 M134 122 C142 106 156 98 172 99 M158 121 C168 110 178 108 188 114",
  "M128 118 C142 134 168 138 192 136 M134 106 C150 120 176 124 198 122 M146 96 C160 106 180 108 192 108",
  "M118 112 l6 22 M138 104 l2 26 M160 102 l-2 26 M180 106 l-6 26",
  "M126 120 C140 106 166 98 190 108 M128 108 C144 94 166 92 182 96 M136 128 C156 116 180 114 198 124",
  "M108 122 q14 -14 26 0 M136 108 q14 -14 26 0 M166 112 q14 -12 26 4 M126 134 q12 -10 22 0",
] as const;

function ManEye({ x, side }: { x: number; side: 1 | -1 }) {
  return (
    <g transform={`translate(${x} 191) scale(${side} 1)`}>
      <path d="M-12 1 C-7 -7 6 -7 12 2 C6 7 -7 7 -12 1Z" fill="#fff" />
      <circle cy="0" r="5.6" fill="#4a3129" /><circle cy="0" r="2.6" fill="#160e0d" /><circle cx={side * 2} cy="-2" r="1.7" fill="#fff" />
      <path d="M-14 1 C-8 -9 6 -9 12.5 2.5 C5 -4.5 -6 -4.5 -14 1Z" fill="#2a1c1b" />
      <path d="M-10 -8 Q0 -12 10 -5" fill="none" stroke="#a87358" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
}

function ManOutfit({ kind, fill, dark, random }: { kind: number; fill: string; dark: string; random: () => number }) {
  const tie = pick(["#7a2f45", "#3f4f86", "#6d5a9c", "#8a6a3a"], random());
  const body = "M14 412 C16 346 58 326 106 304 L150 352 L194 304 C242 326 284 346 286 412Z";
  if (kind === 1) {
    return <g><path d={body} fill={fill} /><path d="M112 282 C124 292 176 292 188 282 L196 322 C176 338 124 338 104 322Z" fill="#ece6df" /><path d="M104 322 C124 338 176 338 196 322 L186 412 L114 412Z" fill="#ddd5cb" /><path d="M114 292 q36 14 72 0 M110 306 q40 16 80 0" fill="none" stroke="#c5bbae" strokeWidth="1.5" /><path d="M104 304 L84 336 L122 412 L58 412 Z M196 304 L216 336 L178 412 L242 412Z" fill={dark} opacity="0.55" /></g>;
  }
  if (kind === 3) {
    return <g><path d={body} fill="#f3f1f6" /><path d="M118 290 L150 346 L126 356 L98 306Z M182 290 L150 346 L174 356 L202 306Z" fill="#fff" stroke="#cfc8da" strokeWidth="1.5" /><path d="M150 350 V412" stroke="#cfc8da" strokeWidth="2" /><circle cx="150" cy="374" r="2.6" fill="#b5acc4" /><circle cx="150" cy="398" r="2.6" fill="#b5acc4" /></g>;
  }
  return (
    <g>
      <path d="M100 306 L150 352 L200 306 L190 412 L110 412Z" fill="#fff" />
      {kind === 0 && <path d="M142 340 H158 L161 354 L168 400 L150 416 L132 400 L139 354Z" fill={tie} />}
      <path d="M14 412 C16 346 58 326 104 303 L144 412Z M286 412 C284 346 242 326 196 303 L156 412Z" fill={fill} />
      <path d="M104 303 L82 344 L100 352 L90 364 L140 412 L144 412Z M196 303 L218 344 L200 352 L210 364 L160 412 L156 412Z" fill={dark} opacity="0.62" />
      <path d="M120 288 L150 344 L128 350 L102 304Z M180 288 L150 344 L172 350 L198 304Z" fill="#fff" stroke="#d5cede" strokeWidth="1.5" />
      <path d="M216 380 l22 -4 l-2 12 l-18 3Z" fill="#fff" opacity="0.92" />
    </g>
  );
}
