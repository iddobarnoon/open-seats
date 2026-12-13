"use client";

import Link from "next/link";
import { useRef, type ReactNode, type RefObject } from "react";
import MembersMap from "@/components/MembersMap";
import { SplitText, gsap, useGSAP } from "@/lib/gsap";
import type { Neighborhood } from "@/lib/merchants";

type Props = {
  businessName: string;
  hood: Neighborhood;
  goals: string[];
  rules: [string, string][];
  /** The member listing card; carries data-flip-id="listing" so it can fly in from the release screen */
  listing: ReactNode;
  /** Where the card sat on the release screen (viewport box), captured right before this screen mounted */
  flipFrom: RefObject<DOMRect | null>;
  onReset: () => void;
};

/**
 * "You're live": the listing card lands in the member feed, the settings check off one by one,
 * and nearby members get pinged on the map. One GSAP timeline, about 2.5 seconds.
 */
export default function LiveScreen({ businessName, hood, goals, rules, listing, flipFrom, onReset }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const notified = Math.round(hood.membersWithinMile * 0.15);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        window.scrollTo({ top: 0 });
        const q = gsap.utils.selector(root);
        const split = SplitText.create(q("[data-headline]"), { type: "lines", mask: "lines" });
        const dots = (q("[data-dot]") as HTMLElement[]).sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order));
        const count = q("[data-notified]")[0] as HTMLElement | undefined;
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });

        // 1. The card flies from the release screen into the feed (or rises in on a fresh load)
        // Measured by hand (not Flip) so React's double-run in development can't skew the landing spot.
        const card = q("[data-flip-id='listing']")[0] as HTMLElement;
        const from = flipFrom.current;
        gsap.set(card, { clearProps: "transform" });
        const to = card.getBoundingClientRect();
        if (from && to.width > 0) {
          tl.from(
            card,
            {
              x: from.left - to.left,
              y: from.top - to.top,
              scale: from.width / to.width,
              transformOrigin: "0 0",
              boxShadow: "0 30px 60px rgba(0,0,0,0.18)",
              duration: 0.95,
              ease: "power3.inOut",
            },
            0,
          );
        } else {
          tl.from(card, { y: 28, opacity: 0, duration: 0.7 }, 0);
        }
        tl.from(q("[data-feed-ghost]"), { y: -24, opacity: 0, duration: 0.6, stagger: 0.08 }, 0.65)
          .fromTo(q("[data-ring]"), { opacity: 1, scale: 1 }, { opacity: 0, scale: 1.05, duration: 0.9, ease: "power2.out", immediateRender: false }, 0.9);

        // 2. The headline rises in line by line
        tl.from(q("[data-eyebrow]"), { opacity: 0, y: 8, duration: 0.4 }, 0.25)
          .from(split.lines, { yPercent: 105, duration: 0.8, stagger: 0.09 }, 0.3)
          .from(q("[data-sub], [data-goal]"), { opacity: 0, y: 10, duration: 0.5, stagger: 0.05 }, 0.6);

        // 3. Each setting checks off: these are on now
        tl.from(q("[data-rule]"), { opacity: 0, x: -10, duration: 0.4, stagger: 0.12 }, 0.85)
          .from(q("[data-check-bg]"), { scale: 0, transformOrigin: "50% 50%", duration: 0.35, stagger: 0.12, ease: "back.out(2)" }, 0.95)
          .from(q("[data-check]"), { drawSVG: "0%", duration: 0.35, stagger: 0.12, ease: "power2.out" }, 1.05);

        // 4. Nearby members get pinged: ripples from the business, then dots light up nearest first
        tl.from(q("[data-map]"), { opacity: 0, y: 14, duration: 0.5 }, 1.0)
          .fromTo(q("[data-ping]"), { scale: 0.6, opacity: 0.9 }, { scale: 7, opacity: 0, duration: 1.6, stagger: 0.4, ease: "power2.out", immediateRender: false }, 1.35)
          .fromTo(dots, { opacity: 0, scale: 0 }, { opacity: 1, scale: 1, duration: 0.3, stagger: 0.025, ease: "back.out(3)" }, 1.45);
        if (count) {
          count.textContent = "0";
          const n = { v: 0 };
          tl.to(n, { v: notified, duration: 1.3, ease: "power2.out", onUpdate: () => (count.textContent = Math.round(n.v).toLocaleString()) }, 1.45);
        }

        // 5. Then the way out
        tl.from(q("[data-actions] > *, [data-footnote]"), { opacity: 0, y: 8, duration: 0.4, stagger: 0.06 }, 1.7);

        return () => {
          split.revert();
          if (count) count.textContent = notified.toLocaleString();
        };
      });

      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set("[data-dot]", { opacity: 1 });
      });
    },
    { scope: root },
  );

  return (
    <div ref={root} className="mx-auto grid max-w-5xl gap-10 md:grid-cols-[1fr_360px]">
      <div>
        <p data-eyebrow className="eyebrow mb-4 flex items-center gap-2">
          <LiveDot />
          You&apos;re live
        </p>
        <h1 data-headline className="display text-[40px] md:text-[52px]">
          {businessName} is on Open Seats™.
        </h1>
        <p data-sub className="mt-4 text-[17px] leading-7 text-ink-soft">
          Your first release is in the member feed for {hood.name}. Members who hold a seat pay through Bilt Checkout and earn
          points for showing up.
        </p>
        {goals.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {goals.map((g) => (
              <span key={g} data-goal className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-[#1f7a4a]">
                {g}
              </span>
            ))}
          </div>
        )}
        <dl className="mt-8 grid text-[15px]">
          {rules.map(([k, v]) => (
            <div key={k} data-rule className="flex items-center justify-between gap-6 border-b border-line py-3">
              <dt className="flex items-center gap-2.5 text-ink-soft">
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="shrink-0">
                  <circle data-check-bg cx="10" cy="10" r="10" fill="#e6f6ed" />
                  <path data-check d="M6 10.4l2.6 2.6L14 7.4" fill="none" stroke="#1f7a4a" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {k}
              </dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        <p data-footnote className="mt-6 text-sm text-ink-soft">
          Every week you&apos;ll get a recap by text: seats filled, revenue lift, and how many first-timers came back at full price.
          In this prototype, releases are saved in your browser only.
        </p>
        <div data-actions className="mt-8 flex flex-wrap gap-3">
          {/* TODO: point Done at the merchant dashboard once it exists (a teammate is building it). */}
          <Link href="/" className="btn-next">
            Done
          </Link>
          <button type="button" onClick={onReset} className="btn-next btn-next-outline">
            Start over
          </button>
        </div>
      </div>

      <div>
        <p className="mb-3 text-sm font-medium">Live in the member feed</p>
        {/* The card sits on top of a short stack of other listings, like the member feed */}
        <div className="relative mb-7">
          <div data-feed-ghost className="absolute inset-x-8 -bottom-6 top-6 rounded-2xl border border-line bg-white/70" />
          <div data-feed-ghost className="absolute inset-x-4 -bottom-3 top-3 rounded-2xl border border-line bg-white" />
          <div className="relative">
            {listing}
            <div data-ring className="pointer-events-none absolute -inset-1 rounded-[20px] border-2 border-blue opacity-0" />
          </div>
        </div>
        <div data-map>
          <MembersMap hood={hood} ping className="" />
          <p className="mt-2.5 text-sm text-ink-soft">
            <span data-notified className="font-medium tabular-nums text-ink">
              {notified.toLocaleString()}
            </span>{" "}
            members within a mile were just notified
          </p>
        </div>
      </div>
    </div>
  );
}

function LiveDot() {
  return (
    <span className="relative flex h-2 w-2">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3fc27c] opacity-60" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#3fc27c]" />
    </span>
  );
}
