"use client";

import Image from "next/image";
import { useRef } from "react";
import { Platform, Sparkle } from "@/components/Art";
import { gsap, useGSAP } from "@/lib/gsap";

type Place = { photo: string; alt: string; what: string; when: string; left: string; x: number; y: number; r: number };

/** Four places near the member, fanned out like cards rising from the platform. */
const PLACES: Place[] = [
  { photo: "/places/flower-table.webp", alt: "Hands arranging pink flowers along a long table", what: "Flower arranging", when: "7:00 PM", left: "2 seats left", x: -282, y: 30, r: -13 },
  { photo: "/places/jazz-piano.webp", alt: "A pianist and bassist playing under a chandelier", what: "Late jazz set", when: "9:30 PM", left: "4 seats left", x: -94, y: 0, r: -4 },
  { photo: "/places/pottery-studio.webp", alt: "Hands shaping a vase on a pottery wheel", what: "Wheel throwing", when: "6:30 PM", left: "1 seat left", x: 94, y: 0, r: 4 },
  { photo: "/places/cedar-sauna.webp", alt: "A cedar sauna glowing orange", what: "Cedar sauna", when: "8:00 PM", left: "3 spots left", x: 282, y: 30, r: 13 },
];

/** Screen 3: the new-feature offer that leads into Open Seats. */
export default function OpenSeatsIntro({ onExplore, onLater }: { onExplore: () => void; onLater: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap
        .timeline()
        .from("[data-new]", { scale: 0.7, opacity: 0, duration: 0.6, ease: "back.out(2)" })
        .from("[data-line]", { y: 24, opacity: 0, duration: 0.7, stagger: 0.1, ease: "power3.out" }, 0.15)
        .from("[data-platform]", { scale: 0.85, opacity: 0, duration: 0.6, ease: "back.out(1.6)" }, 0.3)
        .from("[data-glow]", { scaleY: 0, opacity: 0, duration: 0.7, ease: "power2.out" }, 0.45)
        .from("[data-card]", {
          x: 0,
          y: 200,
          rotate: 0,
          scale: 0.35,
          opacity: 0,
          duration: 1,
          stagger: { each: 0.09, from: "center" },
          ease: "back.out(1.3)",
        }, 0.6)
        .from("[data-spark]", { scale: 0, opacity: 0, duration: 0.5, stagger: 0.08, ease: "back.out(3)" }, 1.1)
        .from("[data-cta]", { y: 16, opacity: 0, duration: 0.5, stagger: 0.08, ease: "power2.out" }, 1.2)
        .add(() => {
          gsap.utils.toArray<HTMLElement>("[data-card]").forEach((el, i) => {
            gsap.to(el, { y: `-=${8 + (i % 2) * 4}`, duration: 2.4 + i * 0.3, ease: "sine.inOut", repeat: -1, yoyo: true });
          });
        });
    },
    { scope: root },
  );

  return (
    <div ref={root} className="flex flex-1 flex-col items-center px-6 pt-[3vh] pb-7 text-center">
      <span data-new className="new-pill">
        <span className="rounded-full bg-blue px-2 py-0.5 text-[11px] font-semibold tracking-[0.06em] text-ink uppercase">New</span>
        Introducing Open Seats™
      </span>
      <h1 data-line className="display mt-5 text-[clamp(40px,4.4vw,60px)]">
        Your neighborhood, <span className="serif-italic">unlocked.</span>
      </h1>
      <p data-line className="mt-4 max-w-[560px] text-[18px] leading-[1.45] text-ink-soft">
        Last-minute seats at the supper clubs, jazz sets and studios around you, at member prices you can
        pay with points.
      </p>

      <div className="stage-fit relative mt-2 h-[clamp(330px,50vh,440px)] w-[min(920px,100%)]">
        <div
          data-glow
          className="absolute bottom-[60px] left-1/2 h-[85%] w-[640px] -translate-x-1/2 origin-bottom rounded-[50%]"
          style={{ background: "radial-gradient(ellipse at 50% 100%, rgba(255,255,255,0.95), rgba(153,213,255,0.4) 45%, rgba(201,184,255,0) 72%)" }}
        />
        <div data-platform className="absolute bottom-0 left-1/2 w-[320px] -translate-x-1/2">
          <Platform className="w-full drop-shadow-[0_18px_30px_rgba(95,182,245,0.35)]" />
        </div>
        {PLACES.map((p) => (
          <div
            key={p.what}
            className="absolute bottom-[80px] left-1/2"
            style={{ transform: `translate(calc(-50% + ${p.x}px), ${p.y}px)` }}
          >
            <figure
              data-card
              className="w-[180px] overflow-hidden rounded-[18px] bg-white p-1.5 text-left shadow-[0_18px_40px_rgba(30,70,120,0.18)]"
              style={{ transform: `rotate(${p.r}deg)` }}
            >
              <div className="relative h-[184px] overflow-hidden rounded-[13px]">
                <Image src={p.photo} alt={p.alt} fill sizes="180px" className="object-cover" />
                <span className="absolute top-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-medium text-ink">
                  {p.left}
                </span>
              </div>
              <figcaption className="px-1.5 pt-2 pb-1">
                <p className="text-[15px] leading-tight font-semibold text-ink">{p.what}</p>
                <p className="mt-0.5 text-[13px] text-ink-soft">Tonight · {p.when}</p>
              </figcaption>
            </figure>
          </div>
        ))}
        <span data-spark className="absolute top-[4%] left-[18%] w-7"><Sparkle color="#99d5ff" className="w-full" /></span>
        <span data-spark className="absolute top-[10%] right-[16%] w-6"><Sparkle color="#c9b8ff" className="w-full" /></span>
        <span data-spark className="absolute top-[0%] left-[52%] w-4"><Sparkle color="#5fb6f5" className="w-full" /></span>
      </div>

      <div className="mt-auto flex w-full flex-col items-center gap-3 pt-6">
        <div data-cta className="flex w-full max-w-[460px] gap-3">
          <button type="button" onClick={onLater} className="btn btn-secondary btn-lg flex-1 !px-6">
            Maybe later
          </button>
          <button type="button" onClick={onExplore} className="btn btn-primary btn-lg flex-[1.4] !px-6">
            Explore near me
          </button>
        </div>
        <p data-cta className="text-[14px] text-ink-soft">
          <span className="text-[#2f7fd0]">✦</span> Book today and it earns 2x. It&apos;s Rent Day.
        </p>
      </div>
    </div>
  );
}
