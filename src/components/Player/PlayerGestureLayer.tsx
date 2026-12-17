"use client";

import { useRef } from "react";
import styles from "./PlayerGestureLayer.module.scss";

type PlayerGestureLayerProps = {
  locked?: boolean;
  on_tap: () => void;
  on_scrub_start: () => void;
  on_scrub_move: (delta_x: number) => void;
  on_scrub_end: () => void;
  on_hold_start: () => void;
  on_hold_end: () => void;
};

export function PlayerGestureLayer({
  locked = false,
  on_tap,
  on_scrub_start,
  on_scrub_move,
  on_scrub_end,
  on_hold_start,
  on_hold_end,
}: PlayerGestureLayerProps) {
  const start_ref = useRef({ x: 0, y: 0 });
  const mode_ref = useRef<"idle" | "pending" | "hold" | "scrub">("idle");
  const hold_timer_ref = useRef<ReturnType<typeof setTimeout> | null>(null);
  const width_ref = useRef(1);

  function clearHoldTimer() {
    if (hold_timer_ref.current) {
      clearTimeout(hold_timer_ref.current);
      hold_timer_ref.current = null;
    }
  }

  return (
    <div
      className={styles.layer}
      onPointerDown={(event) => {
        if (locked) return;
        width_ref.current = event.currentTarget.clientWidth || 1;
        start_ref.current = { x: event.clientX, y: event.clientY };
        mode_ref.current = "pending";
        clearHoldTimer();
        hold_timer_ref.current = setTimeout(() => {
          if (mode_ref.current === "pending") {
            mode_ref.current = "hold";
            on_hold_start();
          }
        }, 1000);
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (mode_ref.current === "idle" || mode_ref.current === "hold") return;
        const dx = event.clientX - start_ref.current.x;
        const dy = event.clientY - start_ref.current.y;
        if (mode_ref.current === "scrub") {
          on_scrub_move(dx);
          return;
        }
        if (Math.abs(dx) >= 12 && Math.abs(dx) >= Math.abs(dy)) {
          clearHoldTimer();
          mode_ref.current = "scrub";
          on_scrub_start();
          on_scrub_move(dx);
        } else if (Math.hypot(dx, dy) > 22) {
          clearHoldTimer();
        }
      }}
      onPointerUp={(event) => {
        clearHoldTimer();
        const mode = mode_ref.current;
        mode_ref.current = "idle";
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
        if (mode === "hold") {
          on_hold_end();
        } else if (mode === "scrub") {
          on_scrub_end();
        } else if (mode === "pending") {
          const dist = Math.hypot(event.clientX - start_ref.current.x, event.clientY - start_ref.current.y);
          if (dist < 10) on_tap();
        }
      }}
      onPointerCancel={() => {
        clearHoldTimer();
        if (mode_ref.current === "hold") on_hold_end();
        if (mode_ref.current === "scrub") on_scrub_end();
        mode_ref.current = "idle";
      }}
    />
  );
}