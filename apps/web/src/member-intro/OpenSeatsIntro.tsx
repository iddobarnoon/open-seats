import flower from "../../../../prototypes/member-intro/public/places/flower-table.webp"
import jazz from "../../../../prototypes/member-intro/public/places/jazz-piano.webp"
import pottery from "../../../../prototypes/member-intro/public/places/pottery-studio.webp"
import cedar from "../../../../prototypes/member-intro/public/places/cedar-sauna.webp"
import { useRef } from "react";
import { GroundShadow, Sparkle } from "./Art.tsx";
import { gsap, useGSAP } from "../lib/gsap.ts";

type Place = { photo: string; alt: string; what: string; when: string; left: string; x: number; y: number; r: number };

/** Four places near the member, fanned out like cards rising from the ground. */
const PLACES: Place[] = [
  { photo: flower, alt: "Hands arranging pink flowers along a long table", what: "Flower arranging", when: "7:00 PM", left: "2 seats left", x: -282, y: 30, r: -13 },
  { photo: jazz, alt: "A pianist and bassist playing under a chandelier", what: "Late jazz set", when: "9:30 PM", left: "4 seats left", x: -94, y: 0, r: -4 },
  { photo: pottery, alt: "Hands shaping a vase on a pottery wheel", what: "Wheel throwing", when: "6:30 PM", left: "1 seat left", x: 94, y: 0, r: 4 },
  { photo: cedar, alt: "A cedar sauna glowing orange", what: "Cedar sauna", when: "8:00 PM", left: "3 spots left", x: 282, y: 30, r: 13 },
];

/** Screen 3: the new-feature offer that leads into Open Seats. */
export default function OpenSeatsIntro({ onExplore, onLater }: { onExplore: () => void; onLater: () => void }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const floats: gsap.core.Tween[] = []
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
            floats.push(gsap.to(el, { y: `-=${8 + (i % 2) * 4}`, duration: 2.4 + i * 0.3, ease: "sine.inOut", repeat: -1, yoyo: true }));
          });
        });
      return () => floats.forEach(tween => tween.kill())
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

      <div className="stage-fit relative mt-2 [@media(min-height:681px)]:-mt-6 h-[clamp(330px,50vh,440px)] w-[min(920px,100%)]">
        <div
          data-glow
          className="absolute bottom-[40px] [@media(min-height:681px)]:bottom-[64px] left-1/2 h-[85%] w-[640px] -translate-x-1/2 origin-bottom"
          style={{ background: "radial-gradient(ellipse 50% 50% at 50% 55%, rgba(153,213,255,0.2), rgba(153,213,255,0.08) 55%, rgba(153,213,255,0) 100%)" }}
        />
        <div data-platform className="absolute bottom-[8px] [@media(min-height:681px)]:bottom-[32px] left-1/2 h-[80px] w-[760px] -translate-x-1/2">
          <GroundShadow className="size-full" />
        </div>
        {PLACES.map((p) => (
          <div
            key={p.what}
            className="absolute bottom-[44px] [@media(min-height:681px)]:bottom-[68px] left-1/2"
            style={{ transform: `translate(calc(-50% + ${p.x}px), ${p.y}px)` }}
          >
            <figure
              data-card
              className="w-[180px] overflow-hidden rounded-[18px] bg-white p-1.5 text-left shadow-[0_18px_40px_rgba(30,70,120,0.18)]"
              style={{ transform: `rotate(${p.r}deg)` }}
            >
              <div className="relative h-[184px] overflow-hidden rounded-[13px]">
                <img src={p.photo} alt={p.alt} className="absolute inset-0 size-full object-cover" />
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
        <span data-spark className="absolute top-[19%] [@media(min-height:681px)]:top-[13%] left-[19%] w-7"><Sparkle color="#99d5ff" className="w-full" /></span>
        <span data-spark className="absolute top-[17%] [@media(min-height:681px)]:top-[11%] right-[17%] w-6"><Sparkle color="#c9b8ff" className="w-full" /></span>
        <span data-spark className="absolute top-[20%] [@media(min-height:681px)]:top-[14%] left-[49%] w-4"><Sparkle color="#5fb6f5" className="w-full" /></span>
      </div>

      <div className="mt-2 flex w-full flex-col items-center gap-3 pt-4">
        <div data-cta className="flex justify-center gap-3">
          <button type="button" onClick={onLater} className="btn btn-secondary !px-7">
            Maybe later
          </button>
          <button type="button" onClick={onExplore} className="btn btn-primary !px-7">
            Explore Open Seats™
          </button>
        </div>
        <p data-cta className="text-[14px] text-ink-soft">
          <span className="text-[#2f7fd0]">✦</span> Book today and it earns 2x. It&apos;s Rent Day.
        </p>
      </div>
    </div>
  );
}
