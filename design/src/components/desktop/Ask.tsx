"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Icon, type Ctx } from "@/components/desktop/Shell";

/* Ask the concierge about anything (Kaya, Dec 13: "almost every touchpoint can be branched off into the concierge
   chat ... through tapping the bell icon, everything could be a context node for a prompt"). A bell on a card,
   category, benefit, row or place hands that thing to the concierge panel as a context node with prompts to start. */

export type AskCtx = Ctx & { kind: "listing" | "category" | "benefit" | "row" | "place"; id?: string; prompts: string[] };

const AskContext = createContext<(c: AskCtx) => void>(() => {});
export const AskProvider = AskContext.Provider;
export const useAsk = () => useContext(AskContext);

export function AskBell({ ctx, size = 32, tone = "light", className = "" }: { ctx: AskCtx; size?: number; tone?: "light" | "white" | "glass"; className?: string }) {
  const ask = useAsk();
  const bg = tone === "white" ? "bg-white shadow-[0_2px_6px_rgba(0,0,0,0.15)] hover:bg-[#f8f8f8]" : tone === "glass" ? "bg-white/85 backdrop-blur hover:bg-white" : "bg-[#f0f0f0] hover:bg-[#e6e6e6]";
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); ask(ctx); }}
      aria-label={`Ask your concierge about ${ctx.title}`}
      title="Ask your concierge"
      className={`grid shrink-0 place-items-center rounded-full text-[#000a14] transition-[background-color,transform] active:scale-90 ${bg} ${className}`}
      style={{ width: size, height: size }}
    >
      <Icon name="bell" size={Math.round(size * 0.52)} />
    </button>
  );
}

/* A sideways rail that fades on whichever side has more to scroll to. */
export function FadeRail({ children, className = "", railRef, fade = "#ffffff" }: { children: ReactNode; className?: string; railRef?: RefObject<HTMLDivElement | null>; fade?: string }) {
  const own = useRef<HTMLDivElement>(null);
  const ref = railRef ?? own;
  const [edge, setEdge] = useState({ start: true, end: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", read); ro.disconnect(); };
  }, [ref]);
  return (
    <div className="relative">
      <div ref={ref} className={`no-scrollbar overflow-x-auto ${className}`}>{children}</div>
      <div className="pointer-events-none absolute left-0 top-0 h-full w-20 transition-opacity duration-300" style={{ background: `linear-gradient(to left, ${fade}00, ${fade})`, opacity: edge.start ? 0 : 1 }} />
      <div className="pointer-events-none absolute right-0 top-0 h-full w-20 transition-opacity duration-300" style={{ background: `linear-gradient(to right, ${fade}00, ${fade})`, opacity: edge.end ? 0 : 1 }} />
    </div>
  );
}
