"use client";

import { useRef, useState } from "react";

export type SwipeDirection = "left" | "right";

const THRESHOLD = 96;
const FLICK_SPEED = 0.55; // px/ms
const FLY_MS = 260;

interface Props {
  children: React.ReactNode;
  /** 一番上のカードだけ操作できる */
  active: boolean;
  /** ボタンやキー操作で飛ばすときに指定する */
  forced: SwipeDirection | null;
  onSwiped: (direction: SwipeDirection) => void;
  labels: Record<SwipeDirection, string>;
}

export function SwipeCard({ children, active, forced, onSwiped, labels }: Props) {
  const start = useRef<{ x: number; y: number; time: number; id: number } | null>(null);
  const done = useRef(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [released, setReleased] = useState<SwipeDirection | null>(null);
  const leaving = active ? (forced ?? released) : null;

  const finish = (direction: SwipeDirection) => {
    if (done.current) return;
    done.current = true;
    onSwiped(direction);
  };

  const release = (e: React.PointerEvent) => {
    const from = start.current;
    if (!from || from.id !== e.pointerId) return;
    start.current = null;
    setDragging(false);
    const dx = e.clientX - from.x;
    const speed = Math.abs(dx) / Math.max(e.timeStamp - from.time, 1);
    if (e.type !== "pointercancel" && (Math.abs(dx) > THRESHOLD || (Math.abs(dx) > 36 && speed > FLICK_SPEED))) {
      setReleased(dx > 0 ? "right" : "left");
    } else setOffset({ x: 0, y: 0 });
  };

  const x = leaving ? (leaving === "right" ? 620 : -620) : offset.x;
  const strength = Math.min(Math.abs(x) / THRESHOLD, 1);
  const transform = active ? `translate3d(${x}px, ${offset.y}px, 0) rotate(${x / 22}deg)` : "scale(0.955) translateY(14px)";

  return (
    <div
      inert={!active}
      data-testid={active ? "top-card" : "next-card"}
      className="absolute inset-0 touch-none select-none overflow-hidden rounded-3xl bg-white shadow-card will-change-transform"
      style={{ transform, transition: dragging ? "none" : `transform ${FLY_MS}ms ease-out`, zIndex: active ? 2 : 1 }}
      onTransitionEnd={(e) => e.target === e.currentTarget && e.propertyName === "transform" && leaving && finish(leaving)}
      onPointerDown={(e) => {
        if (!active || leaving || (e.pointerType === "mouse" && e.button !== 0)) return;
        start.current = { x: e.clientX, y: e.clientY, time: e.timeStamp, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const from = start.current;
        if (!from || from.id !== e.pointerId) return;
        const next = { x: e.clientX - from.x, y: (e.clientY - from.y) * 0.35 };
        // 少し動いてから掴む。タップ（写真送りなど）を邪魔しないため
        if (!dragging && Math.abs(next.x) < 6) return;
        if (!dragging) {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }
        setOffset(next);
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      {children}
      {active && x !== 0 && (
        <span
          aria-hidden
          className={`pointer-events-none absolute top-8 rounded-full px-5 py-2 text-lg font-bold ${x > 0 ? "brand-gradient left-6 text-white" : "right-6 bg-white text-ink shadow-card"}`}
          style={{ opacity: strength }}
        >
          {labels[x > 0 ? "right" : "left"]}
        </span>
      )}
    </div>
  );
}
