"use client";

import { useRef } from "react";
import { Coin, GroundShadow, Sparkle } from "@/components/Art";
import { LineHouse, LineKey } from "@/components/LineArt";
import { gsap, useGSAP } from "@/lib/gsap";

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Screen 2: "Happy Rent Day", with the house rising up and rewards popping out around it. */
export default function RentDay({ name, rent, onContinue }: { name: string; rent: number; onContinue: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const amount = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const stage = root.current?.querySelector<HTMLElement>("[data-stage]");
      if (!stage) return;
      const cx = stage.offsetWidth / 2;
      const cy = stage.offsetHeight - 70;
      const counter = { v: 0 };

      gsap
        .timeline()
        .from("[data-line]", { y: 24, opacity: 0, duration: 0.7, stagger: 0.12, ease: "power3.out" })
        .to(counter, {
          v: rent,
          duration: 1.3,
          ease: "power2.out",
          onUpdate: () => { if (amount.current) amount.current.textContent = money(counter.v); },
        }, 0.25)
        .from("[data-platform]", { scale: 0.85, opacity: 0, duration: 0.6, ease: "back.out(1.6)" }, 0.2)
        .from("[data-glow]", { scaleY: 0, opacity: 0, duration: 0.7, ease: "power2.out" }, 0.4)
        .from("[data-house]", { y: 60, scale: 0.6, opacity: 0, duration: 0.8, ease: "back.out(1.5)" }, 0.45)
        .from("[data-token]", {
          x: (_i: number, el: HTMLElement) => cx - (el.offsetLeft + el.offsetWidth / 2),
          y: (_i: number, el: HTMLElement) => cy - (el.offsetTop + el.offsetHeight / 2),
          scale: 0.2,
          opacity: 0,
          duration: 0.9,
          stagger: { each: 0.07, from: "center" },
          ease: "back.out(1.5)",
        }, 0.8)
        .from("[data-cta]", { y: 16, opacity: 0, duration: 0.5, ease: "power2.out" }, 1.4)
        .add(() => {
          gsap.utils.toArray<HTMLElement>("[data-token]").forEach((el, i) => {
            gsap.to(el, { y: `+=${i % 2 ? 8 : -8}`, duration: 2.2 + (i % 3) * 0.4, ease: "sine.inOut", repeat: -1, yoyo: true });
          });
        });
    },
    { scope: root },
  );

  return (
    <div ref={root} className="flex flex-1 flex-col items-center px-6 pt-[4vh] pb-10 text-center">
      <h1 className="display text-[clamp(40px,4.4vw,60px)]">
        <span data-line className="block">
          Happy <span className="serif-italic">Rent Day</span>, {name}.
        </span>
      </h1>
      <p data-line className="mt-4 text-[18px] text-ink-soft">
        <span ref={amount} className="font-semibold text-ink tabular-nums">{money(rent)}</span> rent paid.
        Today, everything else earns <span className="font-semibold text-ink">2x points</span>.
      </p>

      <div data-stage className="stage-fit relative mt-4 h-[clamp(380px,56vh,520px)] w-[min(880px,100%)]">
        {/* Soft glow behind the house, as on the Open Seats screen */}
        <div
          data-glow
          className="absolute bottom-[50px] left-1/2 h-[80%] w-[600px] -translate-x-1/2 origin-bottom rounded-[50%]"
          style={{ background: "radial-gradient(ellipse at 50% 100%, rgba(255,255,255,0.95), rgba(153,213,255,0.4) 45%, rgba(153,213,255,0) 72%)" }}
        />
        <div data-platform className="absolute bottom-[22px] left-1/2 h-[64px] w-[360px] -translate-x-1/2">
          <GroundShadow className="size-full" />
        </div>
        <div data-house className="absolute bottom-[52px] left-1/2 w-[190px] -translate-x-1/2">
          <LineHouse className="w-full" />
        </div>

        {/* Rewards */}
        <div data-token className="absolute top-[30%] right-[27%]">
          <span className="flex rotate-[6deg] items-center gap-2 rounded-full border-[1.6px] border-ink bg-white py-2 pr-4 pl-2 text-[18px] font-semibold text-ink shadow-[0_10px_30px_rgba(95,182,245,0.25)]">
            <span className="rounded-full border-[1.6px] border-ink bg-blue px-2.5 py-0.5 text-[16px]">2x</span>
            points today
          </span>
        </div>
        <div data-token className="absolute top-[53%] left-[28%]">
          <span className="flex -rotate-6 items-center gap-2 rounded-full bg-accent-soft py-1.5 pr-4 pl-1.5 text-[16px] font-medium text-[#1f8a52] shadow-[0_10px_24px_rgba(63,194,124,0.25)]">
            <span className="grid size-6 place-items-center rounded-full bg-accent">
              <svg viewBox="0 0 12 12" className="w-3" aria-hidden="true">
                <path d="M2.5 6.2 L5 8.5 L9.5 3.5" fill="none" stroke="#ffffff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            Rent paid
          </span>
        </div>
        <div data-token className="absolute top-[57%] right-[26%] w-[112px]">
          <LineKey className="w-full -rotate-[18deg]" />
        </div>
        <div data-token className="absolute top-[30%] left-[31%] w-[66px]">
          <Coin className="w-full -rotate-12 drop-shadow-[0_10px_14px_rgba(224,167,58,0.35)]" />
        </div>

        {/* Soft sparkles, the same as the Open Seats screen */}
        <span data-token className="absolute top-[20%] left-[40%] w-7"><Sparkle color="#99d5ff" className="w-full" /></span>
        <span data-token className="absolute top-[44%] right-[21%] w-6"><Sparkle color="#c9b8ff" className="w-full" /></span>
        <span data-token className="absolute top-[72%] left-[25%] w-5"><Sparkle color="#5fb6f5" className="w-full" /></span>
        <span data-token className="absolute top-[14%] left-[57%] w-4"><Sparkle color="#5fb6f5" className="w-full" /></span>
      </div>

      <div data-cta className="mt-auto w-full max-w-[400px] pt-6">
        <button type="button" onClick={onContinue} className="btn btn-primary btn-lg w-full">
          Continue
        </button>
      </div>
    </div>
  );
}
