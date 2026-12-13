"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import OpenSeatsIntro from "@/components/screens/OpenSeatsIntro";
import PayingRent from "@/components/screens/PayingRent";
import RentDay from "@/components/screens/RentDay";

const MEMBER = { firstName: "Alex", rent: 2189 };

const SCREENS = ["paying", "rent-day", "open-seats"] as const;

/** The demo opener: rent gets paid on Rent Day, then Open Seats is introduced as a new feature. */
export default function IntroFlow() {
  const [index, setIndex] = useState(0);
  // Bumped on restart so the first screen remounts and its animation plays again.
  const [run, setRun] = useState(0);
  const screen = SCREENS[index] ?? "paying";
  const next = () => setIndex((i) => Math.min(i + 1, SCREENS.length - 1));
  const restart = () => {
    setIndex(0);
    setRun((r) => r + 1);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="backdrop plain" aria-hidden="true">
        <span className="b1" />
        <span className="b2" />
        <span className="b3" />
        <span className="b4" />
      </div>

      <header className="flex h-[76px] shrink-0 items-center px-6 md:px-10">
        <button type="button" onClick={restart} aria-label="Bilt, restart the demo" className="flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bilt-logo.png" alt="Bilt" className="block h-[18px] w-auto" />
        </button>
      </header>

      <AnimatePresence mode="wait">
        <motion.main
          key={`${screen}-${run}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col"
        >
          {screen === "paying" && <PayingRent onDone={next} />}
          {screen === "rent-day" && <RentDay name={MEMBER.firstName} rent={MEMBER.rent} onContinue={next} />}
          {screen === "open-seats" && (
            <OpenSeatsIntro
              // TODO: lead into the member's Open Seats onboarding once it exists.
              onExplore={() => {}}
              onLater={restart}
            />
          )}
        </motion.main>
      </AnimatePresence>
    </div>
  );
}
