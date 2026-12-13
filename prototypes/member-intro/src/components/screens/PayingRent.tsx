"use client";

import { useRef } from "react";
import { CheckBadge, House, Platform } from "@/components/Art";
import { gsap, useGSAP } from "@/lib/gsap";

/** Screen 1: a short "Paying your rent…" moment that resolves to a check, then moves on. */
export default function PayingRent({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduce) {
        gsap.set("[data-check-badge]", { scale: 1, opacity: 1 });
        gsap.set("[data-paying]", { opacity: 0 });
        gsap.set("[data-paid]", { opacity: 1, y: 0 });
        const t = gsap.delayedCall(1.4, onDone);
        return () => t.kill();
      }

      const bob = gsap.to("[data-house]", { y: -10, duration: 1.1, ease: "sine.inOut", repeat: -1, yoyo: true, paused: true });
      gsap
        .timeline()
        .from("[data-platform]", { scale: 0.8, opacity: 0, duration: 0.7, ease: "back.out(1.6)" })
        .from("[data-house]", { y: -60, opacity: 0, duration: 0.7, ease: "bounce.out" }, "-=0.35")
        .add(() => { bob.play(); })
        .from("[data-paying]", { opacity: 0, y: 10, duration: 0.4 }, "-=0.4")
        .fromTo("[data-ripple]", { scale: 0.6, opacity: 0.8 }, { scale: 1.6, opacity: 0, duration: 1, stagger: 0.25, ease: "power1.out", immediateRender: false }, "-=0.2")
        .fromTo("[data-check-badge]", { scale: 0, opacity: 0, rotate: -30 }, { scale: 1, opacity: 1, rotate: 0, duration: 0.55, ease: "back.out(2.2)", immediateRender: false }, "+=0.1")
        .from("[data-check]", { drawSVG: "0%", duration: 0.35, ease: "power2.out" }, "-=0.25")
        .to("[data-paying]", { opacity: 0, y: -8, duration: 0.25 }, "<")
        .fromTo("[data-paid]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, immediateRender: false }, "<0.1")
        .to(root.current, { opacity: 0, scale: 0.98, duration: 0.4, ease: "power2.in" }, "+=0.7")
        .call(onDone);
    },
    { scope: root },
  );

  return (
    <div ref={root} className="flex flex-1 flex-col items-center justify-center pb-16">
      <div className="relative h-[320px] w-[380px]">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            data-ripple
            className="absolute bottom-0 left-1/2 h-[140px] w-[360px] -translate-x-1/2 rounded-[50%] border-2 border-blue opacity-0"
          />
        ))}
        <div data-platform className="absolute bottom-0 left-1/2 w-[360px] -translate-x-1/2">
          <Platform className="w-full drop-shadow-[0_18px_30px_rgba(95,182,245,0.35)]" />
        </div>
        <div data-house className="absolute bottom-[80px] left-1/2 w-[170px] -translate-x-1/2">
          <House className="w-full drop-shadow-[0_14px_18px_rgba(62,143,224,0.3)]" />
          <div data-check-badge className="absolute -top-1 -right-4 w-[60px] scale-0 opacity-0">
            <CheckBadge className="w-full drop-shadow-[0_6px_12px_rgba(63,194,124,0.4)]" />
          </div>
        </div>
      </div>
      <div className="relative mt-10 h-9 text-center text-[26px] font-semibold tracking-[-0.02em]" role="status">
        <p data-paying className="ellipsis absolute inset-x-0 whitespace-nowrap">Paying your rent</p>
        <p data-paid className="absolute inset-x-0 whitespace-nowrap opacity-0">Rent paid</p>
      </div>
    </div>
  );
}
