"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import BookingSystem from "@/components/BookingSystem";
import Estimator, { type EstimatorValues } from "@/components/Estimator";
import LiveScreen from "@/components/LiveScreen";
import { gsap } from "@/lib/gsap";
import { DEFAULT_FLOOR, MERCHANT_TYPES, NEIGHBORHOODS, defaultWeek, estimate, money, type MerchantType } from "@/lib/merchants";

const STORAGE_KEY = "openseats.onboarding.v4";

type Rules = {
  floor: number; // share of full price, 0.5–0.9
  releaseWindowHours: number;
  maxSeatsPerSession: number;
  maxPerBooking: number;
  neverRelease: string[];
};

type Business = {
  name: string;
  typeId: string;
  neighborhood: string;
  address: string;
  bookingSystem: string;
  since: string;
};

type Release = {
  title: string;
  startsAt: string; // datetime-local
  capacity: number;
  seats: number;
  price: number;
};

type State = {
  screen: number;
  est: EstimatorValues;
  business: Business;
  goals: string[];
  rules: Rules;
  release: Release;
};

/**
 * Airbnb host-flow structure: each step opens with an intro screen,
 * then asks one question per screen. `segment` drives the progress bar.
 */
const SCREENS = [
  { id: "goals-intro", segment: 0 },
  { id: "goals", segment: 0 },
  { id: "estimate", segment: 0 },
  { id: "fullness", segment: 0 },
  { id: "rules-intro", segment: 1 },
  { id: "window", segment: 1 },
  { id: "floor", segment: 1 },
  { id: "limits", segment: 1 },
  { id: "never", segment: 1 },
  { id: "release-intro", segment: 2 },
  { id: "release", segment: 2 },
  { id: "live", segment: -1 },
] as const;
type ScreenId = (typeof SCREENS)[number]["id"];
const SEGMENTS = 3;

const BOOKING_SYSTEMS = ["Mindbody", "Resy", "OpenTable", "ClassPass", "Square Appointments", "Eventbrite", "None yet"];

type Choice = { id: string; title: string; hint: string; icon: ReactNode };

const GOALS: Choice[] = [
  { id: "fill-slow", title: "A full room, every night", hint: "No more quiet Tuesdays or half-empty late sessions.", icon: <IconClock /> },
  { id: "new-regulars", title: "A neighborhood that knows us", hint: "First-timers who walk in once and keep coming back.", icon: <IconPeople /> },
  { id: "one-night", title: "A night people plan around", hint: "Turn a slow weeknight into the one everyone talks about.", icon: <IconCalendar /> },
  { id: "move-ins", title: "The first place new neighbors find", hint: "Become a favorite for people who just moved nearby.", icon: <IconHome /> },
  { id: "no-shows", title: "Every booked spot actually filled", hint: "Last-minute cancellations get filled instead of wasted.", icon: <IconRefresh /> },
  { id: "test", title: "Room to try something new", hint: "See real demand for a new idea before you commit to it.", icon: <IconSpark /> },
  { id: "keep-prices", title: "Growth without discounting", hint: "Fill empty spots while your regulars keep paying full price.", icon: <IconShield /> },
];

const WINDOWS: (Choice & { hours: number })[] = [
  { id: "2", hours: 2, title: "Last minute only", hint: "Release up to 2 hours before start. Best for walk-in businesses.", icon: <IconBolt /> },
  { id: "4", hours: 4, title: "Same day", hint: "Release up to 4 hours before start. Works for most classes.", icon: <IconSun /> },
  { id: "24", hours: 24, title: "The day before", hint: "Release up to 24 hours ahead. Good for workshops and tastings.", icon: <IconCalendar /> },
  { id: "48", hours: 48, title: "Two days out", hint: "Release up to 48 hours ahead. Gives members time to plan a night.", icon: <IconCalendarRange /> },
];

const NEVER: Choice[] = [
  { id: "Friday nights", title: "Friday nights", hint: "Your busiest nights stay full price.", icon: <IconMoon /> },
  { id: "Saturday nights", title: "Saturday nights", hint: "No releases after 5 PM on Saturdays.", icon: <IconMoon /> },
  { id: "Weekend mornings", title: "Weekend mornings", hint: "Keep brunch-hour sessions for regulars.", icon: <IconSun /> },
  { id: "Holidays", title: "Holidays", hint: "Skip releases on public holidays.", icon: <IconGift /> },
];

/** The next 7:30 PM that is at least two hours away: a typical slow evening session. */
function defaultStart() {
  const d = new Date();
  d.setHours(19, 30, 0, 0);
  if (d.getTime() - Date.now() < 2 * 60 * 60 * 1000) d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function typeById(id: string): MerchantType {
  return MERCHANT_TYPES.find((m) => m.id === id) ?? MERCHANT_TYPES[0];
}

function freshState(params: URLSearchParams): State {
  const type = typeById(params.get("type") ?? "pottery");
  const neighborhood = params.get("hood") ?? "Williamsburg";
  return {
    screen: 0,
    est: { typeId: type.id, neighborhood, ...defaultWeek(type) },
    business: { ...type.sample, typeId: type.id, neighborhood },
    goals: [],
    rules: {
      floor: DEFAULT_FLOOR,
      releaseWindowHours: 4,
      maxSeatsPerSession: 4,
      maxPerBooking: 2,
      neverRelease: ["Saturday nights"],
    },
    release: { title: type.chip.title, startsAt: defaultStart(), capacity: type.week.spots, seats: 4, price: type.avgPrice },
  };
}

function loadState(params: URLSearchParams): State {
  // A fresh estimate in the URL wins over a saved draft.
  if (!params.get("type")) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return repair(JSON.parse(raw) as Partial<State>, params);
    } catch {}
  }
  return freshState(params);
}

/** A draft saved by an earlier build can miss newer fields; fill any gaps from the defaults. */
function repair(saved: Partial<State>, params: URLSearchParams): State {
  const fresh = freshState(params);
  const type = typeById(saved.business?.typeId ?? fresh.business.typeId);
  const week = defaultWeek(type);
  const est: Partial<State["est"]> = saved.est ?? {};
  const num = (n: unknown, fallback: number) => (typeof n === "number" && Number.isFinite(n) ? n : fallback);
  return {
    ...fresh,
    ...saved,
    est: {
      typeId: type.id,
      neighborhood: est.neighborhood ?? fresh.est.neighborhood,
      perWeek: num(est.perWeek, week.perWeek),
      spots: num(est.spots, week.spots),
      booked: num(est.booked, week.booked),
    },
    rules: { ...fresh.rules, ...saved.rules },
    release: { ...fresh.release, ...saved.release },
  };
}

export default function OnboardingFlowInner() {
  const params = useSearchParams();
  const [state, setState] = useState<State>(() => loadState(params));

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Each screen starts at the top, like a page change.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.screen]);

  const type = typeById(state.business.typeId);
  const est = useMemo(() => estimate(type, state.est, state.rules.floor), [type, state.est, state.rules.floor]);

  const set = <K extends keyof State>(key: K, value: State[K]) => setState((s) => ({ ...s, [key]: value }));
  const setRules = (patch: Partial<Rules>) => setState((s) => ({ ...s, rules: { ...s.rules, ...patch } }));
  const screen: ScreenId = SCREENS[state.screen].id;
  const segment = SCREENS[state.screen].segment;

  const next = () =>
    setState((s) => {
      const leaving = SCREENS[s.screen].id;
      // "Keep my prices intact" starts the floor higher.
      const rules =
        leaving === "goals" && s.goals.includes("keep-prices") && s.rules.floor < 0.8 ? { ...s.rules, floor: 0.8 } : s.rules;
      return { ...s, rules, screen: Math.min(s.screen + 1, SCREENS.length - 1) };
    });
  const back = () => set("screen", Math.max(state.screen - 1, 0));
  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(freshState(new URLSearchParams()));
  };

  // Finish setup: a short "publishing" beat, the form clears away, then the listing card flies to the live screen.
  const [publishing, setPublishing] = useState(false);
  const screenRef = useRef<HTMLDivElement>(null);
  const flipFrom = useRef<DOMRect | null>(null);
  const finish = () => {
    if (publishing) return;
    flipFrom.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return next();
    setPublishing(true);
    window.setTimeout(() => {
      const form = screenRef.current?.querySelectorAll("h1, h1 + p, [data-release-fields], [data-release-note], [data-keep] > p") ?? [];
      gsap.to(form, { opacity: 0, y: -10, duration: 0.3, stagger: 0.04, ease: "power2.in" });
      gsap.to("[data-flow-footer]", {
        opacity: 0,
        duration: 0.3,
        delay: 0.1,
        onComplete: () => {
          flipFrom.current = document.querySelector("[data-flip-id='listing']")?.getBoundingClientRect() ?? null;
          setPublishing(false);
          next();
        },
      });
    }, 800);
  };

  const hood = NEIGHBORHOODS.find((n) => n.name === state.business.neighborhood) ?? NEIGHBORHOODS[0];

  const toggleGoal = (id: string) =>
    set(
      "goals",
      state.goals.includes(id) ? state.goals.filter((g) => g !== id) : state.goals.length < 3 ? [...state.goals, id] : state.goals,
    );

  const canContinue: Partial<Record<ScreenId, boolean>> = {
    goals: state.goals.length > 0,
    release: state.release.title.trim().length > 1 && state.release.seats > 0 && state.release.seats <= state.release.capacity,
  };

  const discounted = Math.round(state.release.price * state.rules.floor);
  const pts = discounted * 80; // ~1.25¢ per point, labelled as an estimate

  return (
    <div className="flex min-h-screen flex-col">
      <FlowHeader />

      <div className={`flex flex-1 items-center px-6 md:px-12 ${screen === "live" ? "pb-16" : "pb-36"} pt-2`}>
        {/* Each screen eases up into place. The live screen runs its own GSAP sequence instead. */}
        <motion.div
          key={state.screen}
          ref={screenRef}
          className="w-full"
          initial={screen === "live" ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          {screen === "goals-intro" && (
            <StepIntro
              title={"Tell us about\nyour goals"}
              body="You're already on Neighborhood OS, so we know the basics. In this step, tell us what you want Open Seats™ to do for you, and we'll show what it could be worth."
              photo={type.scenes[0].src}
              alt={type.scenes[0].alt}
            >
              <KnownProfile business={state.business} onChange={(b) => set("business", b)} />
            </StepIntro>
          )}

          {screen === "goals" && (
            <Question
              title={`Where do you want to take ${state.business.name}?`}
              subtitle="Pick up to 3. We'll shape Open Seats™ around them."
            >
              {GOALS.map((g) => {
                const on = state.goals.includes(g.id);
                return (
                  <OptionCard
                    key={g.id}
                    choice={g}
                    selected={on}
                    disabled={!on && state.goals.length >= 3}
                    onClick={() => toggleGoal(g.id)}
                  />
                );
              })}
            </Question>
          )}

          {screen === "estimate" && (
            <div className="mx-auto max-w-6xl">
              <Estimator
                initial={state.est}
                businessName={state.business.name}
                bookingSystem={state.business.bookingSystem}
                onChange={(v) =>
                  setState((s) => {
                    const t = typeById(v.typeId);
                    const same = s.business.typeId === v.typeId;
                    return {
                      ...s,
                      est: v,
                      business: same
                        ? { ...s.business, neighborhood: v.neighborhood }
                        : { ...t.sample, typeId: v.typeId, neighborhood: v.neighborhood },
                      release: same
                        ? s.release
                        : { ...s.release, title: t.chip.title, price: t.avgPrice, capacity: v.spots },
                    };
                  })
                }
              />
            </div>
          )}

          {screen === "fullness" && (
            <Question
              title={`How full is a typical ${type.words.session}?`}
              subtitle="A rough guess is fine. We'll use it to fine-tune your estimate."
            >
              <div className="rounded-2xl border border-line px-6 py-10 text-center">
                <p className="display text-[64px] leading-none tabular-nums md:text-[80px]">
                  {state.est.booked} of {state.est.spots}
                </p>
                <p className="mt-3 text-[15px] text-ink-soft">
                  {type.words.spots} booked in a typical {type.words.session}
                </p>
                <div className="mx-auto mt-8 max-w-sm">
                  <input
                    type="range"
                    min={1}
                    max={state.est.spots}
                    value={state.est.booked}
                    onChange={(e) => setState((s) => ({ ...s, est: { ...s.est, booked: Number(e.target.value) } }))}
                    className="slider"
                    style={{ ["--pct" as string]: `${((state.est.booked - 1) / Math.max(1, state.est.spots - 1)) * 100}%` }}
                    aria-label={`Booked ${type.words.spots} in a typical ${type.words.session}`}
                  />
                  <div className="mt-2 flex justify-between text-xs text-label">
                    <span>Mostly empty</span>
                    <span>Sold out</span>
                  </div>
                </div>
                <p className="mt-6 text-sm text-ink-soft">
                  {est.openPerWeek > 0 ? (
                    <>
                      About {est.openPerWeek} open {type.words.spots} a week, worth about{" "}
                      <span className="font-medium text-ink">{money(est.revenue)}</span> a month.
                    </>
                  ) : (
                    <>Your {type.words.sessions} sell out. Open Seats™ only fills the gaps, so there&apos;s nothing to release.</>
                  )}
                </p>
              </div>
            </Question>
          )}

          {screen === "rules-intro" && (
            <StepIntro
              title="Set your rules"
              body="Next, decide what Open Seats™ can release without asking you first: how early, how low, how many seats, and which nights are off limits. Set it once and change it any time."
              photo={type.scenes[1].src}
              alt={type.scenes[1].alt}
            />
          )}

          {screen === "window" && (
            <Question title="How early can we release empty seats?" subtitle="We only release a seat once it's clear it won't sell at full price.">
              {WINDOWS.map((w) => (
                <OptionCard
                  key={w.id}
                  choice={w}
                  selected={state.rules.releaseWindowHours === w.hours}
                  onClick={() => setRules({ releaseWindowHours: w.hours })}
                />
              ))}
            </Question>
          )}

          {screen === "floor" && (
            <Question title="What's the lowest price you'd accept?" subtitle="Open Seats™ never goes below this floor. Your own members never see the discount.">
              <div className="rounded-2xl border border-line px-6 py-10 text-center">
                <p className="display text-[64px] leading-none tabular-nums md:text-[80px]">
                  {money(Math.round(type.avgPrice * state.rules.floor))}
                </p>
                <p className="mt-3 text-[15px] text-ink-soft">
                  per seat · {Math.round(state.rules.floor * 100)}% of your usual {money(type.avgPrice)}
                </p>
                <div className="mx-auto mt-8 max-w-sm">
                  <input
                    type="range"
                    min={50}
                    max={90}
                    step={5}
                    value={Math.round(state.rules.floor * 100)}
                    onChange={(e) => setRules({ floor: Number(e.target.value) / 100 })}
                    className="slider"
                    style={{ ["--pct" as string]: `${((state.rules.floor * 100 - 50) / 40) * 100}%` }}
                    aria-label="Floor price"
                  />
                  <div className="mt-2 flex justify-between text-xs text-label">
                    <span>50%</span>
                    <span>90%</span>
                  </div>
                </div>
                <p className="mt-6 text-sm text-ink-soft">
                  At this floor: about <span className="font-medium text-ink">{money(est.revenue)}</span> a month from{" "}
                  {est.seatsFilled} {type.words.spots}.
                </p>
              </div>
            </Question>
          )}

          {screen === "limits" && (
            <Question title="Share some limits" subtitle="You'll tune these per session later.">
              <div className="divide-y divide-line">
                <CounterRow
                  label="Seats per session"
                  hint="The most we'll release for any one class or seating."
                  value={state.rules.maxSeatsPerSession}
                  min={1}
                  max={30}
                  onChange={(v) => setRules({ maxSeatsPerSession: v })}
                />
                <CounterRow
                  label="Seats per booking"
                  hint="How many seats one member can hold at once."
                  value={state.rules.maxPerBooking}
                  min={1}
                  max={8}
                  onChange={(v) => setRules({ maxPerBooking: v })}
                />
              </div>
            </Question>
          )}

          {screen === "never" && (
            <Question title="When should we never release seats?" subtitle="Pick any that apply. These stay full price for your regulars.">
              {NEVER.map((n) => {
                const on = state.rules.neverRelease.includes(n.id);
                return (
                  <OptionCard
                    key={n.id}
                    choice={n}
                    selected={on}
                    onClick={() =>
                      setRules({
                        neverRelease: on ? state.rules.neverRelease.filter((o) => o !== n.id) : [...state.rules.neverRelease, n.id],
                      })
                    }
                  />
                );
              })}
            </Question>
          )}

          {screen === "release-intro" && (
            <StepIntro
              title="Release your first seats"
              body="Finally, pick a session that usually runs light and release a few seats. They go straight into the Open Seats™ feed for Bilt members nearby."
              photo={type.photo}
              alt={type.alt}
            />
          )}

          {screen === "release" && (
            <Question title="Which session has empty seats?" subtitle="You can hide or reopen it any time.">
              <div data-release-fields className="overflow-hidden rounded-xl border border-[#b0b0b0]">
                <StackedField label="Session">
                  <input
                    className="w-full bg-transparent text-[16px] outline-none"
                    value={state.release.title}
                    onChange={(e) => set("release", { ...state.release, title: e.target.value })}
                  />
                </StackedField>
                <StackedField label="Starts">
                  <input
                    type="datetime-local"
                    className="w-full bg-transparent text-[16px] outline-none"
                    value={state.release.startsAt}
                    onChange={(e) => set("release", { ...state.release, startsAt: e.target.value })}
                  />
                </StackedField>
                <div className="grid grid-cols-3 divide-x divide-[#b0b0b0]">
                  <StackedField label="Capacity" last>
                    <input
                      type="number"
                      min={1}
                      className="w-full bg-transparent text-[16px] outline-none"
                      value={state.release.capacity}
                      onChange={(e) => set("release", { ...state.release, capacity: Number(e.target.value) })}
                    />
                  </StackedField>
                  <StackedField label="Seats to release" last>
                    <input
                      type="number"
                      min={1}
                      max={state.release.capacity}
                      className="w-full bg-transparent text-[16px] outline-none"
                      value={state.release.seats}
                      onChange={(e) => set("release", { ...state.release, seats: Number(e.target.value) })}
                    />
                  </StackedField>
                  <StackedField label="Full price ($)" last>
                    <input
                      type="number"
                      min={0}
                      className="w-full bg-transparent text-[16px] outline-none"
                      value={state.release.price}
                      onChange={(e) => set("release", { ...state.release, price: Number(e.target.value) })}
                    />
                  </StackedField>
                </div>
              </div>
              {state.release.seats > state.rules.maxSeatsPerSession && (
                <p data-release-note className="text-sm text-[#b4551f]">
                  That&apos;s above your limit of {state.rules.maxSeatsPerSession} seats per session. Open Seats™ will cap it.
                </p>
              )}
              <div data-keep className="pt-4">
                <p className="mb-3 text-sm font-medium">How members will see it</p>
                <ListingPreview state={state} discounted={discounted} pts={pts} />
              </div>
            </Question>
          )}

          {screen === "live" && (
            <LiveScreen
              businessName={state.business.name}
              hood={hood}
              goals={state.goals.map((id) => GOALS.find((g) => g.id === id)?.title).filter((t): t is string => !!t)}
              rules={[
                ["Floor price", `${Math.round(state.rules.floor * 100)}% of full price`],
                ["Release window", `${state.rules.releaseWindowHours} hours before start`],
                ["Limits", `${state.rules.maxSeatsPerSession} per session · ${state.rules.maxPerBooking} per booking`],
                ["Never on", state.rules.neverRelease.join(", ") || "No blackout times"],
              ]}
              listing={<ListingPreview state={state} discounted={discounted} pts={pts} live />}
              flipFrom={flipFrom}
              onReset={reset}
            />
          )}
        </motion.div>
      </div>

      {screen !== "live" && (
        <FlowFooter
          segment={segment}
          screenIdx={state.screen}
          onBack={back}
          onNext={screen === "release" ? finish : next}
          busy={publishing}
          backDisabled={state.screen === 0}
          nextDisabled={canContinue[screen] === false}
          nextLabel={screen === "release" ? "Finish setup" : "Next"}
        />
      )}
    </div>
  );
}

/* ───────────────────────── Chrome ───────────────────────── */

function FlowHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="flex items-center justify-between px-6 py-5 md:px-12 md:py-7">
      <Link href="/" aria-label="Bilt Open Seats home">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/bilt-logo.png" alt="Bilt" className="block h-[14px] w-auto md:h-4" />
      </Link>
      <div className="relative flex items-center gap-3">
        <button type="button" className="pill-outline" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          Questions?
        </button>
        {open && (
          <div className="fade-enter absolute right-0 top-14 z-40 w-[320px] rounded-2xl border border-line bg-white p-5 text-sm shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
            {[
              ["Will my regulars see the discount?", "No. Released seats only show to Bilt members inside your release window, never on your own site."],
              ["Do I need a new dashboard?", "No. Open Seats™ sits beside your booking system, and you approve releases by text."],
              ["How do I get paid?", "Members pay through Bilt Checkout. Payouts land with your usual Bilt settlement."],
            ].map(([q, a]) => (
              <div key={q} className="border-b border-line py-3 first:pt-0 last:border-0 last:pb-0">
                <p className="font-medium">{q}</p>
                <p className="mt-1 text-ink-soft">{a}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}

function FlowFooter({
  segment,
  screenIdx,
  onBack,
  onNext,
  backDisabled,
  nextDisabled,
  nextLabel,
  busy = false,
}: {
  segment: number;
  screenIdx: number;
  onBack: () => void;
  onNext: () => void;
  backDisabled: boolean;
  nextDisabled: boolean;
  nextLabel: string;
  busy?: boolean;
}) {
  const inSegment = SCREENS.map((s, i) => ({ ...s, i })).filter((s) => s.segment === segment);
  const pos = inSegment.findIndex((s) => s.i === screenIdx);
  const fill = ((pos + 1) / inSegment.length) * 100;

  return (
    <div data-flow-footer className="fixed inset-x-0 bottom-0 z-20 bg-white">
      <div className="flex gap-2">
        {Array.from({ length: SEGMENTS }).map((_, i) => (
          <div key={i} className="h-1.5 flex-1 overflow-hidden bg-[#ebebeb]">
            <div
              className="h-full bg-ink transition-[width] duration-500 ease-out"
              style={{ width: i < segment ? "100%" : i === segment ? `${fill}%` : "0%" }}
            />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between px-6 py-4 md:px-12">
        {backDisabled ? (
          <Link href="/" className="rounded-lg px-2 py-2 text-[16px] font-semibold underline underline-offset-4 hover:bg-surface">
            Back
          </Link>
        ) : (
          <button
            type="button"
            onClick={onBack}
            className="rounded-lg px-2 py-2 text-[16px] font-semibold underline underline-offset-4 hover:bg-surface"
          >
            Back
          </button>
        )}
        <button type="button" onClick={onNext} disabled={nextDisabled || busy} aria-busy={busy} className={`btn-next min-w-[148px] ${busy ? "disabled:!bg-ink" : ""}`}>
          {busy ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden />
              Publishing…
            </>
          ) : (
            nextLabel
          )}
        </button>
      </div>
    </div>
  );
}

/* ───────────────────────── Building blocks ───────────────────────── */

function Question({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[640px]">
      <h1 className="display text-[32px] leading-[1.15] md:text-[40px]">{title}</h1>
      {subtitle && <p className="mt-3 text-[17px] text-ink-soft">{subtitle}</p>}
      <div className="mt-8 grid gap-3">{children}</div>
    </div>
  );
}

function OptionCard({
  choice,
  selected,
  disabled,
  onClick,
}: {
  choice: Choice;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      className="option-card"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      whileTap={disabled ? undefined : { scale: 0.985 }}
      transition={{ type: "spring", stiffness: 600, damping: 30 }}
    >
      <span className="min-w-0">
        <span className="block text-[18px] tracking-tight">{choice.title}</span>
        <span className="mt-1 block max-w-[46ch] text-[15px] leading-5 text-ink-soft">{choice.hint}</span>
      </span>
      {/* The icon gives a small bounce when the card is picked */}
      <motion.span
        className="shrink-0 text-ink"
        animate={selected ? { scale: [1, 1.16, 1], rotate: [0, -6, 0] } : { scale: 1, rotate: 0 }}
        transition={{ duration: 0.38, ease: "easeOut" }}
      >
        {choice.icon}
      </motion.span>
    </motion.button>
  );
}

function CounterRow({
  label,
  hint,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const btn =
    "flex h-9 w-9 items-center justify-center rounded-full border border-[#b0b0b0] text-ink-soft transition hover:border-ink hover:text-ink disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-[#b0b0b0]";
  return (
    <div className="flex items-center justify-between gap-6 py-6">
      <div>
        <p className="text-[18px] tracking-tight">{label}</p>
        <p className="mt-1 text-[15px] text-ink-soft">{hint}</p>
      </div>
      <div className="flex shrink-0 items-center gap-4">
        <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Fewer ${label.toLowerCase()}`}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M2 6h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
        <span className="w-6 text-center text-[16px] tabular-nums">{value}</span>
        <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M2 6h8M6 2v8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function StackedField({ label, children, last }: { label: string; children: ReactNode; last?: boolean }) {
  return (
    <label className={`block px-4 py-3 focus-within:bg-surface ${last ? "" : "border-b border-[#b0b0b0]"}`}>
      <span className="block text-xs text-ink-soft">{label}</span>
      <span className="mt-0.5 block">{children}</span>
    </label>
  );
}

function StepIntro({
  title,
  body,
  photo,
  alt,
  children,
}: {
  title: string;
  body: string;
  photo: string;
  alt: string;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2 lg:gap-20">
      <div>
        <h1 className="display whitespace-pre-line text-[36px] md:text-[48px]">{title}</h1>
        <p className="mt-4 max-w-md text-[16px] leading-6 text-ink-soft">{body}</p>
        {children && <div className="mt-8 max-w-md">{children}</div>}
      </div>
      <div className="aspect-[4/5] overflow-hidden rounded-[var(--radius-media)] md:aspect-square">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt={alt} className="h-full w-full object-cover" />
      </div>
    </div>
  );
}

/** Profile pulled from Neighborhood OS (mocked). Editable in place. */
function KnownProfile({ business, onChange }: { business: Business; onChange: (b: Business) => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-soft">From Neighborhood OS</p>
        <button type="button" onClick={() => setEditing((e) => !e)} className="text-sm font-medium underline underline-offset-4">
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {!editing ? (
        <dl className="mt-3 grid gap-1.5 text-sm">
          {(
            [
              ["Business", business.name],
              ["Neighborhood", business.neighborhood],
              ["Address", business.address],
              ["Bookings in", <BookingSystem key="booking" name={business.bookingSystem} />],
              ["Bilt partner since", business.since],
            ] as [string, ReactNode][]
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-ink-soft">{k}</dt>
              <dd className="text-right font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="mt-3 grid gap-3">
          <label>
            <span className="field-label">Business name</span>
            <input className="field" value={business.name} onChange={(e) => onChange({ ...business, name: e.target.value })} />
          </label>
          <label>
            <span className="field-label">Neighborhood</span>
            <select className="field" value={business.neighborhood} onChange={(e) => onChange({ ...business, neighborhood: e.target.value })}>
              {NEIGHBORHOODS.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">Address</span>
            <input className="field" value={business.address} onChange={(e) => onChange({ ...business, address: e.target.value })} />
          </label>
          <label>
            <span className="field-label">Booking system</span>
            <select className="field" value={business.bookingSystem} onChange={(e) => onChange({ ...business, bookingSystem: e.target.value })}>
              {BOOKING_SYSTEMS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
        </div>
      )}
    </div>
  );
}

function ListingPreview({ state, discounted, pts, live }: { state: State; discounted: number; pts: number; live?: boolean }) {
  const type = typeById(state.business.typeId);
  const starts = state.release.startsAt ? new Date(state.release.startsAt) : null;
  const when = starts ? starts.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "Soon";
  const off = Math.round((1 - state.rules.floor) * 100);
  return (
    <div data-flip-id="listing" className={`overflow-hidden rounded-2xl border border-line bg-white shadow-[0_8px_24px_rgba(0,0,0,0.08)] ${live ? "" : "max-w-sm"}`}>
      <div className="relative aspect-[4/3]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={type.photo} alt={type.alt} className="h-full w-full object-cover" />
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-medium">{type.word.replace(/s$/, "")}</span>
        {off > 0 && (
          <span className="absolute right-3 top-3 px-1 py-1 text-xs font-semibold text-white [text-shadow:0_1px_6px_rgba(0,0,0,0.55)]">
            Last minute · {off}% off
          </span>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-center justify-between gap-3 text-xs">
          <p className="text-ink-soft">
            {when} · {state.business.neighborhood}
          </p>
          <p className="flex items-center gap-1.5 font-medium text-[#1f7a4a]">
            {live && (
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#3fc27c] opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#3fc27c]" />
              </span>
            )}
            {Math.min(state.release.seats, state.rules.maxSeatsPerSession)} seats left
          </p>
        </div>
        <p className="mt-1 text-lg leading-tight">{state.release.title || "Untitled session"}</p>
        <p className="mt-0.5 text-[15px] text-ink-soft">{state.business.name}</p>
        <div className="mt-4 flex items-end justify-between">
          <div>
            <p className="text-lg font-medium">
              {money(discounted)} <span className="text-sm font-normal text-label line-through">{money(state.release.price)}</span>
            </p>
            <p className="text-xs text-ink-soft">or ~{pts.toLocaleString()} pts</p>
          </div>
          {/* What members tap; shown here as a preview only */}
          <span aria-hidden className="rounded-full bg-ink px-6 py-2.5 text-sm font-medium text-white">
            Book
          </span>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Icons (Airbnb-style line icons) ───────────────────────── */

const ico = {
  width: 36,
  height: 36,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.4,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
function IconClock() { return <svg {...ico}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>; }
function IconPeople() { return <svg {...ico}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><circle cx="17" cy="9" r="2.5" /><path d="M16 15.5a5 5 0 0 1 5.5 4.5" /></svg>; }
function IconCalendar() { return <svg {...ico}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /><rect x="13" y="14" width="4" height="3" fill="currentColor" stroke="none" /></svg>; }
function IconCalendarRange() { return <svg {...ico}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7 15h10" /></svg>; }
function IconHome() { return <svg {...ico}><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>; }
function IconRefresh() { return <svg {...ico}><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></svg>; }
function IconSpark() { return <svg {...ico}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 17l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></svg>; }
function IconShield() { return <svg {...ico}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>; }
function IconBolt() { return <svg {...ico}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>; }
function IconSun() { return <svg {...ico}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>; }
function IconMoon() { return <svg {...ico}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>; }
function IconGift() { return <svg {...ico}><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M5 12v9h14v-9M12 8v13" /><path d="M12 8S10.5 3 8 3.5 7.5 8 12 8zM12 8s1.5-5 4-4.5S16.5 8 12 8z" /></svg>; }
