"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

/**
 * Placeholder screens for the member flow. Replace each one with the real design:
 * 1. Rent paid: "Congrats, Alex. You just paid your rent."
 * 2. Open Seats intro: "We made this for you, based on what you like."
 */
const SCREENS = ["rent-paid", "open-seats-intro"] as const;
type Screen = (typeof SCREENS)[number];

const MEMBER = { firstName: "Alex", rent: 2850, points: 2850 };

export default function IntroFlow() {
  const [index, setIndex] = useState(0);
  const screen: Screen = SCREENS[index] ?? "rent-paid";
  const next = () => setIndex((i) => Math.min(i + 1, SCREENS.length - 1));
  const back = () => setIndex((i) => Math.max(i - 1, 0));

  return (
    <div className="flex h-full flex-col">
      <AnimatePresence mode="wait">
        <motion.div
          key={screen}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-1 flex-col px-6 pt-20 pb-10"
        >
          {screen === "rent-paid" ? (
            <>
              <p className="eyebrow">Rent paid</p>
              <h1 className="display mt-3 text-[34px]">
                Congrats, {MEMBER.firstName}.
                <br />
                <span className="serif-italic">You just paid your rent.</span>
              </h1>
              <p className="mt-4 text-[15px] text-ink-soft">
                ${MEMBER.rent.toLocaleString()} paid · {MEMBER.points.toLocaleString()} points earned
              </p>
              <div className="mt-auto">
                <button type="button" onClick={next} className="btn btn-primary w-full">
                  Continue
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow">New on Bilt</p>
              <h1 className="display mt-3 text-[34px]">
                Open Seats<sup className="text-[0.45em]">™</sup>
              </h1>
              <p className="mt-4 text-[15px] text-ink-soft">
                Placeholder: introduce the feature here, built from the member&apos;s interests.
              </p>
              <div className="mt-auto flex flex-col gap-2">
                <button type="button" className="btn btn-blue w-full">
                  See tonight&apos;s seats
                </button>
                <button type="button" onClick={back} className="btn btn-ghost w-full">
                  Back
                </button>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
