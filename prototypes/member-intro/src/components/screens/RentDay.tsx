"use client";

import { useRef } from "react";
import { Coin, House, Key, Platform, Sparkle } from "@/components/Art";
import { gsap, useGSAP } from "@/lib/gsap";

const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** Screen 2: "Happy Rent Day" with a burst of rewards rising out of the platform. */
export default function RentDay({ name, rent, onContinue }: { name: string; rent: number; onContinue: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const amount = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const stage = root.current?.querySelector<HTMLElement>("[data-stage]");
      if (!stage) return;
      const cx = stage.offsetWidth / 2;
      const cy = stage.offsetHeight - 90;
      const counter = { v: 0 };

      const tl = gsap.timeline();
      tl.from("[data-line]", { y: 24, opacity: 0, duration: 0.7, stagger: 0.12, ease: "power3.out" })
        .to(counter, {
          v: rent,
          duration: 1.3,
          ease: "power2.out",
          onUpdate: () => { if (amount.current) amount.current.textContent = money(counter.v); },
        }, 0.25)
        .from("[data-platform]", { scale: 0.85, opacity: 0, duration: 0.6, ease: "back.out(1.6)" }, 0.2)
        .from("[data-beam]", { scaleY: 0, opacity: 0, duration: 0.7, ease: "power2.out" }, 0.45)
        .from("[data-token]", {
          x: (_i: number, el: HTMLElement) => cx - (el.offsetLeft + el.offsetWidth / 2),
          y: (_i: number, el: HTMLElement) => cy - (el.offsetTop + el.offsetHeight / 2),
          scale: 0.2,
          rotate: () => gsap.utils.random(-90, 90),
          opacity: 0,
          duration: 0.9,
          stagger: { each: 0.06, from: "center" },
          ease: "back.out(1.5)",
        }, 0.7)
        .from("[data-cta]", { y: 16, opacity: 0, duration: 0.5, ease: "power2.out" }, 1.4)
        .add(() => {
          gsap.utils.toArray<HTMLElement>("[data-token]").forEach((el) => {
            gsap.to(el, {
              y: `+=${gsap.utils.random(6, 14)}`,
              rotate: `+=${gsap.utils.random(-6, 6)}`,
              duration: gsap.utils.random(1.8, 3),
              ease: "sine.inOut",
              repeat: -1,
              yoyo: true,
            });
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
        <div
          data-beam
          className="absolute bottom-[76px] left-1/2 h-[84%] w-[460px] -translate-x-1/2 origin-bottom"
          style={{
            clipPath: "polygon(36% 100%, 64% 100%, 100% 0, 0 0)",
            background: "linear-gradient(to top, rgba(255,255,255,0.95), rgba(153,213,255,0.45) 55%, rgba(201,184,255,0) 100%)",
            filter: "blur(4px)",
          }}
        />
        <div data-platform className="absolute bottom-0 left-1/2 w-[310px] -translate-x-1/2">
          <Platform className="w-full drop-shadow-[0_18px_30px_rgba(95,182,245,0.35)]" />
        </div>

        {/* Glow orbs */}
        <span data-token className="absolute top-[30%] left-[18%] size-24 rounded-full bg-[radial-gradient(circle,#ffe7a3_30%,rgba(255,231,163,0)_70%)]" />
        <span data-token className="absolute top-[58%] right-[18%] size-20 rounded-full bg-[radial-gradient(circle,#b9a8ff_30%,rgba(185,168,255,0)_70%)]" />
        <span data-token className="absolute top-[8%] left-[38%] size-5 rounded-full bg-[#5fb6f5] shadow-[0_0_18px_#99d5ff]" />
        <span data-token className="absolute top-[70%] left-[28%] size-4 rounded-full bg-[#c9b8ff] shadow-[0_0_14px_#c9b8ff]" />

        {/* Rewards */}
        <div data-token className="absolute top-[6%] right-[20%] rotate-[8deg] rounded-full bg-white px-5 py-2.5 text-[19px] font-semibold text-[#2f7fd0] shadow-[0_10px_30px_rgba(95,182,245,0.35)]">
          ✦ 2x points today
        </div>
        <div data-token className="absolute top-[24%] left-1/2 w-[150px] -translate-x-1/2">
          <House className="w-full drop-shadow-[0_14px_18px_rgba(62,143,224,0.3)]" />
        </div>
        <div data-token className="absolute top-[18%] left-[24%] w-[92px] -rotate-12">
          <Coin className="w-full drop-shadow-[0_10px_14px_rgba(224,167,58,0.35)]" />
        </div>
        <div data-token className="absolute top-[44%] right-[24%] w-[150px] -rotate-[20deg]">
          <Key className="w-full drop-shadow-[0_10px_14px_rgba(111,140,240,0.35)]" />
        </div>
        <div data-token className="absolute top-[52%] left-[27%] flex items-center gap-1.5 rounded-full bg-[#e4f6ec] px-4 py-2 text-[16px] font-medium text-[#1f8a52] shadow-[0_8px_20px_rgba(63,194,124,0.25)] -rotate-6">
          <span className="grid size-5 place-items-center rounded-full bg-[#3fc27c] text-[11px] text-white">✓</span>
          Rent paid
        </div>
        <div data-token className="absolute top-[2%] left-[26%] w-7"><Sparkle color="#99d5ff" className="w-full" /></div>
        <div data-token className="absolute top-[36%] right-[12%] w-6"><Sparkle color="#c9b8ff" className="w-full" /></div>
        <div data-token className="absolute top-[62%] left-[38%] w-5"><Sparkle color="#5fb6f5" className="w-full" /></div>
      </div>

      <div data-cta className="mt-auto w-full max-w-[400px] pt-6">
        <button type="button" onClick={onContinue} className="btn btn-primary btn-lg w-full">
          Continue
        </button>
      </div>
    </div>
  );
}
