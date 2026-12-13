"use client";

import { useRef } from "react";
import { RentPaidScene } from "@/components/LineArt";
import { gsap, useGSAP } from "@/lib/gsap";

/**
 * Screen 1: the house draws itself in while rent is paying, coins float up around it,
 * then a blue check lands on it, "Rent paid", and the flow moves on.
 */
export default function PayingRent({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.set("[data-paying]", { opacity: 0 });
        gsap.set("[data-paid]", { opacity: 1, y: 0 });
        const t = gsap.delayedCall(1.4, onDone);
        return () => t.kill();
      }

      const floats: gsap.core.Tween[] = [];
      const float = () => {
        gsap.utils.toArray<SVGElement>("[data-coin], [data-accent]").forEach((el, i) => {
          floats.push(
            gsap.to(el, { y: i % 2 ? 7 : -7, rotate: i % 2 ? 4 : -4, duration: 2 + i * 0.35, ease: "sine.inOut", repeat: -1, yoyo: true }),
          );
        });
      };

      gsap.set("[data-check-mark]", { opacity: 0 });
      const tl = gsap.timeline();
      tl.from("[data-house] [data-draw]", { drawSVG: "0%", duration: 0.9, stagger: 0.06, ease: "power2.inOut" })
        .from("[data-house] [data-draw]", { fillOpacity: 0, duration: 0.5, stagger: 0.04 }, 0.45)
        .from("[data-house]", { y: 14, duration: 1, ease: "power3.out" }, 0)
        .from("[data-coin]", { y: 40, opacity: 0, scale: 0.6, transformOrigin: "50% 50%", duration: 0.7, stagger: 0.1, ease: "back.out(1.8)" }, 0.5)
        .from("[data-accent]", { scale: 0, opacity: 0, transformOrigin: "50% 50%", duration: 0.5, stagger: 0.1, ease: "back.out(2.4)" }, 0.8)
        .add(float, 1.3)
        .from("[data-paying]", { opacity: 0, y: 10, duration: 0.4 }, 0.3)
        // The check drops in and settles with a little overshoot.
        .fromTo(
          "[data-check-mark]",
          { opacity: 0, y: -90, rotate: -18, scale: 0.7 },
          { opacity: 1, y: 0, rotate: 0, scale: 1, duration: 0.75, ease: "back.out(1.7)", immediateRender: false },
          2.1,
        )
        .to("[data-house]", { y: 4, duration: 0.12, yoyo: true, repeat: 1, ease: "power1.out" }, 2.55)
        .to("[data-paying]", { opacity: 0, y: -8, duration: 0.25 }, 2.3)
        .fromTo("[data-paid]", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.35, immediateRender: false }, 2.4)
        .to(root.current, { opacity: 0, y: -10, duration: 0.4, ease: "power2.in" }, "+=0.9")
        .call(onDone);

      return () => floats.forEach((f) => f.kill());
    },
    { scope: root },
  );

  return (
    <div ref={root} className="flex flex-1 flex-col items-center justify-center pb-16">
      <RentPaidScene className="stage-fit w-[min(440px,80vw)]" />
      <div className="relative mt-8 h-9 w-full text-center text-[26px] font-semibold tracking-[-0.02em]" role="status">
        <p data-paying className="ellipsis absolute inset-x-0 whitespace-nowrap">Paying your rent</p>
        <p data-paid className="absolute inset-x-0 whitespace-nowrap opacity-0">Rent paid</p>
      </div>
    </div>
  );
}
