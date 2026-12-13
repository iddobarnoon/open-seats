"use client";

import { useMemo, useState } from "react";
import BookingSystem from "@/components/BookingSystem";
import AnimatedNumber from "@/components/motion/AnimatedNumber";
import WeekView from "@/components/WeekView";
import {
  DEFAULT_FLOOR,
  MERCHANT_TYPES,
  NEIGHBORHOODS,
  defaultWeek,
  estimate,
  money,
  type WeekInput,
} from "@/lib/merchants";

export type EstimatorValues = { typeId: string; neighborhood: string } & WeekInput;

type Props = {
  initial: EstimatorValues;
  businessName: string;
  bookingSystem: string;
  onChange: (v: EstimatorValues) => void;
};

/** "Greenpoint Clay Studio" → "Greenpoint Clay Studio’s"; "Tidewater Baths" → "Tidewater Baths’" */
const possessive = (name: string) => (name.endsWith("s") ? `${name}’` : `${name}’s`);

/**
 * Onboarding estimate: starts from the schedule Bilt already sees in the merchant's
 * booking system, asks one question in their own words, and shows the week it would fill.
 */
export default function Estimator({ initial, businessName, bookingSystem, onChange }: Props) {
  const [v, setV] = useState<EstimatorValues>(initial);
  const [editingWeek, setEditingWeek] = useState(false);
  const [editingType, setEditingType] = useState(false);
  const [explain, setExplain] = useState(false);

  const type = MERCHANT_TYPES.find((m) => m.id === v.typeId) ?? MERCHANT_TYPES[0];
  const hood = NEIGHBORHOODS.find((n) => n.name === v.neighborhood) ?? NEIGHBORHOODS[0];
  const est = useMemo(() => estimate(type, v), [type, v]);
  const w = type.words;

  const update = (patch: Partial<EstimatorValues>) => {
    let next = { ...v, ...patch };
    // A new business type brings its own schedule and vocabulary.
    if (patch.typeId && patch.typeId !== v.typeId) {
      const t = MERCHANT_TYPES.find((m) => m.id === patch.typeId) ?? type;
      next = { ...next, ...defaultWeek(t) };
    }
    next.booked = Math.min(next.booked, next.spots);
    setV(next);
    onChange(next);
  };

  return (
    <div className="grid items-center gap-10 md:grid-cols-2 lg:gap-16">
      <div>
        <h2 className="display text-[34px] sm:text-[40px] lg:text-[46px]">
          {possessive(businessName)} open {w.spots} could earn{" "}
          <span className="whitespace-nowrap">
            <AnimatedNumber value={est.revenue} format={money} /> a month
          </span>
        </h2>
        <p className="mt-4 max-w-lg text-[16px] leading-6 text-ink-soft">
          Bilt members nearby could book about <span className="tabular-nums">{est.seatsFilled}</span> of your empty{" "}
          {w.spots} each month, paying at least {money(est.perSeat)} each. Around{" "}
          <span className="tabular-nums">{est.newGuests}</span> would be first-time customers.
        </p>
        <button
          type="button"
          onClick={() => setExplain((e) => !e)}
          className="mt-2 text-sm text-ink-soft underline underline-offset-4 hover:text-ink"
        >
          How we estimate this
        </button>
        {explain && (
          <p className="fade-enter mt-3 max-w-md text-sm leading-6 text-ink-soft">
            {est.openPerWeek} open {w.spots} a week × the {Math.round(est.fillShare * 100)}% Bilt members typically fill
            (we only release last-minute gaps, within your limits) × at least {money(est.perSeat)}, which is{" "}
            {Math.round(DEFAULT_FLOOR * 100)}% of your usual {money(type.avgPrice)} × 4.3 weeks. Your schedule and
            member counts are simulated in this prototype.
          </p>
        )}

        {/* What Bilt already knows from their booking system */}
        <div className="mt-8 rounded-2xl border border-line px-5 py-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-sm text-ink-soft">
              From{" "}
              <span className="font-medium text-ink">
                <BookingSystem name={bookingSystem} />
              </span>
            </p>
            <button
              type="button"
              onClick={() => setEditingWeek((e) => !e)}
              className="text-sm font-medium underline underline-offset-4"
            >
              {editingWeek ? "Done" : "Edit"}
            </button>
          </div>
          {!editingWeek ? (
            <p className="mt-2 text-[16px]">
              <span className="tabular-nums">{v.perWeek}</span> {w.sessions} a week ·{" "}
              <span className="tabular-nums">{v.spots}</span> {w.spots} each
            </p>
          ) : (
            <div className="fade-enter mt-3 grid gap-3">
              <Stepper
                label={`${cap(w.sessions)} a week`}
                value={v.perWeek}
                min={1}
                max={80}
                onChange={(n) => update({ perWeek: n })}
              />
              <Stepper
                label={`${cap(w.spots)} per ${w.session}`}
                value={v.spots}
                min={2}
                max={60}
                onChange={(n) => update({ spots: n })}
              />
            </div>
          )}
        </div>

        {/* Bilt already knows this; changing it is a quiet secondary action */}
        <div className="mt-6 text-sm text-ink-soft">
          {!editingType ? (
            <p>
              Showing a {type.noun} in {v.neighborhood}.{" "}
              <button type="button" onClick={() => setEditingType(true)} className="font-medium text-ink underline underline-offset-4">
                Change
              </button>
            </p>
          ) : (
            <div className="fade-enter grid gap-3 sm:grid-cols-2">
              <label>
                <span className="field-label">Type of business</span>
                <select className="field" value={type.id} onChange={(e) => update({ typeId: e.target.value })}>
                  {MERCHANT_TYPES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.word}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="field-label">Neighborhood</span>
                <select className="field" value={v.neighborhood} onChange={(e) => update({ neighborhood: e.target.value })}>
                  {NEIGHBORHOODS.map((n) => (
                    <option key={n.name} value={n.name}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </div>
      </div>

      <WeekView type={type} week={v} businessName={businessName} fillShare={est.fillShare} hood={hood} />
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const btn =
    "flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-soft hover:border-ink hover:text-ink disabled:opacity-30 disabled:hover:border-line";
  return (
    <div className="flex items-center justify-between">
      <span className="text-[15px]">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer: ${label}`}>
          −
        </button>
        <span className="w-6 text-center tabular-nums">{value}</span>
        <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More: ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}
