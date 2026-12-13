import partnersVerifone from "../../../../prototypes/merchant-onboarding/public/partners/verifone.png"
import partnersLyft from "../../../../prototypes/merchant-onboarding/public/partners/lyft.png"
import partnersGreystar from "../../../../prototypes/merchant-onboarding/public/partners/greystar.png"
import partnersMarriottBonvoy from "../../../../prototypes/merchant-onboarding/public/partners/marriott-bonvoy.png"
import partnersAmParking from "../../../../prototypes/merchant-onboarding/public/partners/am-parking.png"
import partnersCityParking from "../../../../prototypes/merchant-onboarding/public/partners/city-parking.png"

import { useEffect, useState } from "react";
import LaurelStat from "./LaurelStat.tsx";

// Partner logos cut from the provided strip; heights tuned so each reads at a similar weight.
const PARTNERS = [
  { logo: partnersVerifone, name: "Verifone", h: 17 },
  { logo: partnersLyft, name: "Lyft", h: 21 },
  { logo: partnersGreystar, name: "Greystar", h: 15 },
  { logo: partnersMarriottBonvoy, name: "Marriott Bonvoy", h: 19 },
  { logo: partnersAmParking, name: "AM Parking", h: 20 },
  { logo: partnersCityParking, name: "City Parking", h: 18 },
];
import { MERCHANT_TYPES } from "./merchants.ts";

const INTERVAL = 2800;

export default function Hero() {
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % MERCHANT_TYPES.length), INTERVAL);
    return () => clearInterval(t);
  }, []);

  const current = MERCHANT_TYPES[i] ?? MERCHANT_TYPES[0];

  return (
    <section>
      <div className="mx-auto grid max-w-7xl items-stretch gap-10 px-6 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:px-10 md:pb-24 md:pt-16 lg:gap-16">
        {/* Copy is centered in the column; the logo row sits on the photo's bottom edge. */}
        <div className="flex flex-col">
          <div className="flex flex-1 flex-col justify-center">
          <h1 className="display text-[44px] sm:text-[56px] lg:text-[68px]">
            <span className="whitespace-nowrap">Open Seats<sup className="ml-0.5 align-super text-[0.3em] font-normal">™</sup></span>
            <br />
            <span className="whitespace-nowrap">
              for{" "}
              <span
                key={current.id}
                className="serif-italic fade-enter inline-block text-[44px] sm:text-[60px] lg:text-[76px]"
              >
                {current.word.toLowerCase()}
              </span>
            </span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-7 text-ink-soft">
            Turn tonight&apos;s empty seats into revenue and new regulars. We match your last-minute
            openings with Bilt members who live nearby, then fill them for you.
          </p>
          <div className="mt-9">
            <a href="/merchant-onboarding/setup" className="btn btn-blue btn-lg">
              Get Started
            </a>
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
            <LaurelStat value="8M+" label="Bilt members" />
            <LaurelStat value="50K+" label="Local merchants" />
          </div>
          </div>
          <div className="mt-10 md:mt-8">
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-4 [--logo-scale:0.8] xl:gap-x-7 xl:[--logo-scale:1]">
              {PARTNERS.map((p) => (
                <li key={p.name}>
                  <img
                    src={p.logo}
                    alt={p.name}
                    style={{ height: `calc(${p.h}px * var(--logo-scale))` }}
                    className="block w-auto opacity-[0.28]"
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Photo card that crossfades in sync with the rotating word */}
        <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[var(--radius-media)] bg-surface shadow-[0_12px_32px_rgba(0,0,0,0.12)] md:aspect-[5/6]">
          {MERCHANT_TYPES.map((m, idx) => (

            <img
              key={m.id}
              src={m.photo}
              alt={m.alt}
              className="absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ease-out"
              style={{ opacity: idx === i ? 1 : 0 }}
              loading={idx === 0 ? "eager" : "lazy"}
            />
          ))}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />

          {/* Floating seat chip, like Airbnb's price pins */}
          <div
            key={`chip-${current.id}`}
            className="glass float-in absolute bottom-5 left-5 right-5 flex items-center justify-between rounded-[22px] px-4 py-3 text-white"
          >
            <div>
              <p className="text-sm font-semibold">{current.chip.title}</p>
              <p className="text-xs text-white/75">{current.chip.time}</p>
            </div>
            <span className="glass-pill rounded-full px-3 py-1 text-xs font-semibold text-white">
              {current.chip.seats} open seats
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
