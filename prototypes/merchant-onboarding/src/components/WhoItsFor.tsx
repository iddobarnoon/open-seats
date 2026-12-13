"use client";

import { useRef } from "react";
import { gsap, useGSAP } from "@/lib/gsap";
import { MERCHANT_TYPES } from "@/lib/merchants";

/**
 * Every kind of merchant Open Seats™ serves. On desktop the section pins while you scroll,
 * the cards slide sideways until the last one is in view, then the page carries on to the footer.
 * Phones and reduced-motion users get a plain swipeable row instead.
 */
export default function WhoItsFor() {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
        const el = track.current;
        if (!el) return;
        // How far the row has to travel so the last card lines up with the right edge
        const distance = () => Math.max(0, el.scrollWidth - el.clientWidth);
        const tween = gsap.to(el, {
          x: () => -distance(),
          ease: "none",
          scrollTrigger: {
            trigger: section.current,
            start: "center center",
            end: () => `+=${distance()}`,
            pin: true,
            // The page layout is a flex column, where GSAP leaves out the pin's scroll room by default
            pinSpacing: true,
            scrub: 0.6,
            invalidateOnRefresh: true,
          },
        });
        if (bar.current) {
          gsap.fromTo(bar.current, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: section.current, start: "center center", end: () => `+=${distance()}`, scrub: 0.6, invalidateOnRefresh: true } });
        }
        return () => tween.scrollTrigger?.kill();
      });
    },
    { scope: section },
  );

  return (
    <section ref={section} id="merchants" className="overflow-hidden border-t border-line bg-white">
      <div className="mx-auto max-w-7xl px-6 py-20 md:px-10 md:py-24">
        <p className="eyebrow mb-4">Who it&apos;s for</p>
        <h2 className="display text-3xl md:text-[44px]">
          For any business
          <br className="hidden sm:block" /> with a schedule and spots to fill.
        </h2>
        <div
          ref={track}
          className="-mx-6 mt-12 flex snap-x gap-4 overflow-x-auto px-6 pb-2 md:mx-0 md:snap-none md:overflow-visible md:px-0 [scrollbar-width:none]"
        >
          {MERCHANT_TYPES.map((m) => (
            <div key={m.id} className="w-[220px] shrink-0 snap-start overflow-hidden rounded-2xl border border-line bg-white md:w-[280px]">
              <div className="aspect-[4/5] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.photo} alt={m.alt} className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" loading="lazy" />
              </div>
              <div className="flex items-center justify-between px-4 py-3">
                <p className="text-[15px]">{m.word}</p>
                <p className="text-xs text-label">from {"$" + Math.round(m.avgPrice * 0.7)}</p>
              </div>
            </div>
          ))}
        </div>
        {/* Scroll progress through the merchant row (desktop only) */}
        <div className="mt-8 hidden h-[2px] w-40 overflow-hidden rounded-full bg-line md:block" aria-hidden>
          <div ref={bar} className="h-full origin-left scale-x-0 bg-ink" />
        </div>
      </div>
    </section>
  );
}
