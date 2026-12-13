"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/**
 * A number that counts up when it first appears and rolls to new values when it changes.
 * Text is written straight to the DOM, so counting never re-renders React.
 */
export default function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce) {
      el.textContent = format(value);
      shown.current = value;
      return;
    }
    const first = shown.current === 0;
    const controls = animate(shown.current, value, {
      duration: first ? 1.2 : 0.5,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        shown.current = v;
        el.textContent = format(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [value, format, reduce]);

  return (
    <span ref={ref} className="tabular-nums">
      {format(0)}
    </span>
  );
}
