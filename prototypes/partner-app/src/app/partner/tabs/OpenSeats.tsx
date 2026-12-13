"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AskConcierge, useConcierge, useOnScreen } from "../concierge-context";
import { Badge, Button, Simulated, SuggestedTag, suggestedBox } from "@/components/ui";
import { IconChevron, IconClose, IconMessage, IconPlus } from "@/components/icons";
import { DAY_NAMES, hourLabel, usd } from "@/lib/time";
import { card, CardTitle, INK, Legend, SectionTitle, SOFT } from "../kit";
import type { RulesView, Suggestion } from "@/lib/offering";
import type { SetProposal } from "@/lib/patterns";
import type { RuleSet, Rules, SetRules, SlotRule, WeeklySlot } from "@/lib/pricing";

const OLIVE = "#2f6aa3";
const GREEN = "#000a14"; // Classes on Open Seats (solid ink, the "planned" look), and a group in the mini week
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const SHORT_DAY = DAY_NAMES.map((d) => d.slice(0, 3));

// Mirrors lib/pricing.ts (which is server-only): the default set's id and the cap on sets.
const STANDARD = "standard";
const MAX_SETS = 8;
// One color per rule set, in order. Standard has none: it's what every class starts on.
const SET_COLORS = ["#7f77dd", "#1d9e75", "#d85a30", "#d4537e", "#378add", "#ba7517", "#639922", "#888780"];

/** A fresh id for a rule set made on this page (the server keeps ids it can read). */
let setSeq = 0;
const newSetId = () => `set_${Date.now().toString(36)}${(setSeq++).toString(36)}`;

type Draft = { rules: Rules; slots: string[]; sets: RuleSet[]; assign: Record<string, SlotRule> };
const draftOf = (v: RulesView): Draft => ({ rules: v.rules, slots: v.offered, sets: v.plan.sets, assign: v.plan.assign });
const pickSet = (r: Rules): SetRules => ({ floorPoints: r.floorPoints, releaseWindowHours: r.releaseWindowHours, maxSeats: r.maxSeats, slowSlotBonusPct: r.slowSlotBonusPct, releaseBelowPct: r.releaseBelowPct });
const setRulesOf = (d: Draft, id: string): SetRules => id === STANDARD ? pickSet(d.rules) : d.sets.find((x) => x.id === id)?.rules ?? pickSet(d.rules);
const setOfSlot = (d: Draft, key: string) => d.assign[key]?.set ?? STANDARD;
const setNameIn = (d: Draft, id: string) => id === STANDARD ? "Standard" : d.sets.find((x) => x.id === id)?.name || "Rule set";
const colorOf = (d: Draft, id: string) => id === STANDARD ? null : SET_COLORS[d.sets.findIndex((x) => x.id === id) % SET_COLORS.length];
/** Comparable form: Standard classes with no tweaks carry no assignment, order doesn't matter. */
function norm(d: Draft) {
  const assign = Object.entries(d.assign).filter(([, a]) => a.set !== STANDARD || Object.keys(a.overrides).length).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify({ rules: d.rules, slots: [...d.slots].sort(), sets: d.sets, assign });
}

/** Where the owner manages Open Seats: which weekly classes are on it, and the rule sets that price them. */
export default function OpenSeats({ studioId }: { studioId: string }) {
  const [view, setView] = useState<RulesView | null>(null);
  const [saved, setSaved] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [active, setActive] = useState(STANDARD);
  const [creating, setCreating] = useState(false);
  // A rule set the owner is pointing at (hovering or focusing its tab): its classes light up in Your week.
  const [spot, setSpot] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  // What each rule was before the owner changed it this visit, keyed by rule set and rule, for Undo.
  const [before, setBefore] = useState<Record<string, number>>({});
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch(`/api/partner/${studioId}/open-seats`).then((r) => r.json()).then((v: RulesView) => {
      const d = draftOf(v);
      setView(v); setSaved(d); setDraft(d);
    });
  }, [studioId]);

  // A rule set confirmed in the concierge saved straight to the studio: reload, keeping unsaved edits if there are any.
  const savedRef = useRef(saved), draftRef = useRef(draft);
  useEffect(() => { savedRef.current = saved; draftRef.current = draft; }, [saved, draft]);
  useEffect(() => {
    const reload = () => fetch(`/api/partner/${studioId}/open-seats`).then((r) => r.json()).then((v: RulesView) => {
      const d = draftOf(v);
      const editing = savedRef.current && draftRef.current && norm(savedRef.current) !== norm(draftRef.current);
      setView(v); setSaved(d);
      if (!editing) setDraft(d);
    });
    window.addEventListener("open-seats:changed", reload);
    return () => window.removeEventListener("open-seats:changed", reload);
  }, [studioId]);

  // Every change saves itself after a short pause.
  function change(next: Draft) {
    setDraft(next); setState("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/partner/${studioId}/open-seats`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
      const j = await r.json();
      if (!r.ok) { setErr(j.error); setState("idle"); return; }
      setView(j); setSaved(draftOf(j)); setErr(null); setState("saved");
    }, 400);
  }

  if (!view || !draft || !saved) return <p className="t-body text-muted">Loading Open Seats…</p>;
  const activeId = active === STANDARD || draft.sets.some((x) => x.id === active) ? active : STANDARD;
  const activeRules: Rules = { ...draft.rules, ...setRulesOf(draft, activeId) };
  const activeSet = draft.sets.find((x) => x.id === activeId);
  type RuleKey = "floorPoints" | "releaseWindowHours" | "releaseBelowPct" | "maxSeats";
  const was = (k: RuleKey, format: (v: number) => string) => {
    const old = before[`${activeId}:${k}`];
    if (old === undefined || Math.abs(old - activeRules[k]) < 1e-9) return undefined;
    return { was: format(old), undo: () => { setBefore((b) => { const next = { ...b }; delete next[`${activeId}:${k}`]; return next; }); updateSet({ [k]: old }, false); } };
  };
  const activeName = activeSet?.name ?? "Standard";

  function updateSet(patch: Partial<SetRules>, remember = true) {
    if (remember) setBefore((b) => {
      const next = { ...b };
      for (const k of Object.keys(patch) as (keyof SetRules)[]) {
        const v = activeRules[k];
        if (typeof v === "number" && next[`${activeId}:${k}`] === undefined) next[`${activeId}:${k}`] = v;
      }
      return next;
    });
    if (activeId === STANDARD) change({ ...draft!, rules: { ...draft!.rules, ...patch } });
    else change({ ...draft!, sets: draft!.sets.map((x) => x.id === activeId ? { ...x, rules: { ...x.rules, ...patch } } : x) });
  }
  function newSet() {
    const taken = new Set(["standard", ...draft!.sets.map((x) => x.name.toLowerCase())]);
    let n = draft!.sets.length + 2;
    while (taken.has(`rule set ${n}`)) n++;
    const id = newSetId();
    change({ ...draft!, sets: [...draft!.sets, { id, name: `Rule set ${n}`, rules: setRulesOf(draft!, activeId) }] });
    setActive(id);
  }
  function deleteSet(id: string) {
    const assign = Object.fromEntries(Object.entries(draft!.assign).map(([k, a]) => [k, a.set === id ? { ...a, set: STANDARD } : a]));
    change({ ...draft!, sets: draft!.sets.filter((x) => x.id !== id), assign });
    setActive(STANDARD);
  }
  /** Make a proposed rule set real (in the draft): add the set, move its classes in, put them on Open Seats. */
  function applyProposal(p: SetProposal): string {
    const d = draft!;
    const taken = new Set(["standard", ...d.sets.map((x) => x.name.toLowerCase())]);
    let name = p.name, n = 2;
    while (taken.has(name.toLowerCase())) name = `${p.name} ${n++}`;
    const id = newSetId();
    const assign = { ...d.assign };
    for (const k of p.keys) assign[k] = { set: id, overrides: d.assign[k]?.overrides ?? {} };
    // Same as picking a class in Your week: a never-release time that covers it goes.
    const adding = view!.week.filter((s) => p.keys.includes(s.key));
    const neverRelease = d.rules.neverRelease.filter((b) => !adding.some((s) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
    change({ ...d, rules: { ...d.rules, neverRelease }, slots: [...new Set([...d.slots, ...p.keys])], sets: [...d.sets, { id, name, rules: p.rules }], assign });
    setActive(id);
    return id;
  }
  function openSet(id: string) {
    setActive(id);
    document.getElementById("your-rules")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  const countIn = (id: string) => draft.slots.filter((k) => setOfSlot(draft, k) === id).length;
  const suggest = view.setSuggest[activeId] ?? view.suggest;
  const floorUsd = (pts: number) => Math.round(pts * view.pointValueUsd);
  const toPoints = (usdValue: number) => Math.round(usdValue / view.pointValueUsd / 100) * 100;

  return (
    <section className="flex flex-col gap-8">
      <SectionTitle
        eyebrow="Open Seats"
        title="Manage Open Seats"
        ask="Help me set up Open Seats: which classes, and what rules?"
        action={
          <div className="flex items-center gap-3">
            {state === "saving" && <span className="t-small text-muted">Saving…</span>}
            {state === "saved" && <Badge tone="positive">Saved</Badge>}
          </div>
        }
      />
      {err && <p className="t-body text-warning">{err}</p>}

      <WeekCard week={view.week} draft={draft} onChange={change} spot={spot} onOpenSet={openSet} pointValueUsd={view.pointValueUsd} />

      <StartFromWeek patterns={view.patterns} draft={draft} week={view.week} pointValueUsd={view.pointValueUsd}
        canAdd={draft.sets.length < MAX_SETS} onApply={applyProposal} onReview={openSet} />

      <div id="your-rules" className={`${card} @container scroll-mt-6 p-5 sm:p-7`}>
        <CardTitle ask={`Is my "${activeName}" rule set right? ${setLabel(activeName, activeRules, view.pointValueUsd)}.`}>Your rules</CardTitle>

        <div className="mb-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Rule sets">
          {[{ id: STANDARD, name: "Standard" }, ...draft.sets].map((x) => {
            const on = x.id === activeId, color = colorOf(draft, x.id);
            return (
              <button key={x.id} role="tab" aria-selected={on} onClick={() => setActive(x.id)}
                onMouseEnter={() => setSpot(x.id)} onMouseLeave={() => setSpot(null)} onFocus={() => setSpot(x.id)} onBlur={() => setSpot(null)}
                className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 t-small transition-colors ${on ? "border-primary bg-primary text-on-primary" : "border-hairline text-ink hover:bg-secondary"}`}>
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={color ? { background: color } : { border: "1.5px solid currentColor", opacity: 0.6 }} />
                {x.name}
                <span className={`tabular-nums ${on ? "opacity-70" : "text-muted"}`}>{countIn(x.id)}</span>
              </button>
            );
          })}
          {draft.sets.length < MAX_SETS && (
            <button onClick={() => setCreating(!creating)} aria-expanded={creating}
              className={`inline-flex h-10 items-center gap-1 rounded-full border border-dashed px-4 t-small text-ink transition-colors ${creating ? "border-primary bg-secondary" : "border-hairline hover:bg-secondary"}`}>
              <IconPlus size={14} />New rule set
            </button>
          )}
        </div>

        {creating && (
          <div className="mb-6 rounded-2xl border border-hairline bg-subtle-bg p-4 sm:p-5">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="t-body font-medium text-ink">New rule set</p>
                <p className="t-small text-muted">Describe it to the concierge, or start from a copy.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setCreating(false)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted hover:bg-secondary hover:text-ink"><IconClose size={14} /></button>
            </div>
            <div className="flex flex-wrap gap-2">
              <DescribeSet label="Describe it to the concierge" prompt="Help me make a new rule set: which classes should it cover, and what rules should they get?" />
              <Button size="lg" variant="ghost" onClick={() => { newSet(); setCreating(false); }}>Copy {activeName}</Button>
            </div>
          </div>
        )}

        <SetClasses week={view.week} draft={draft} setId={activeId} setName={activeName} onChange={change} />

        {activeSet && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-5">
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="t-small text-muted">Name</span>
              <input value={activeSet.name} maxLength={40} aria-label="Rule set name"
                onChange={(e) => change({ ...draft, sets: draft.sets.map((x) => x.id === activeSet.id ? { ...x, name: e.target.value } : x) })}
                className="h-11 max-w-xs rounded-full border border-hairline bg-transparent px-4 t-body text-ink outline-none focus:border-primary" />
            </label>
            <Button variant="ghost" onClick={() => deleteSet(activeSet.id)}>Delete rule set</Button>
          </div>
        )}

        <div className="max-w-2xl">
          <div className="flex flex-col">
            <Rule label="Floor price" hint="Lowest seat price" changed={was("floorPoints", (v) => `$${floorUsd(v)}`)}>
              <NumberField label="Floor price in dollars" prefix="$" unit="" min={5} max={200} value={floorUsd(activeRules.floorPoints)}
                onCommit={(v) => updateSet({ floorPoints: toPoints(v) })} />
            </Rule>
            <Rule label="Release window" hint="How early seats go on sale" changed={was("releaseWindowHours", (h) => `${h}h`)}
              suggestion={Math.abs(activeRules.releaseWindowHours - suggest.releaseWindowHours.value) < 1e-6 ? undefined : <Suggest s={suggest.releaseWindowHours} format={(h) => `${h}h`}
                onApply={(h) => updateSet({ releaseWindowHours: h })} />}>
              <NumberField label="Release window in hours" unit="h" min={2} max={168} value={activeRules.releaseWindowHours}
                onCommit={(h) => updateSet({ releaseWindowHours: h })} />
            </Rule>
            <Rule label="Release below" hint="Stop selling once a class is this full" changed={was("releaseBelowPct", (v) => `${Math.round(v * 100)}%`)}
              suggestion={Math.abs(activeRules.releaseBelowPct - suggest.releaseBelowPct.value) < 1e-6 ? undefined : <Suggest s={suggest.releaseBelowPct} format={(p) => `${Math.round(p * 100)}%`}
                onApply={(p) => updateSet({ releaseBelowPct: p })} />}>
              <NumberField label="Release below, percent full" unit="%" min={30} max={100} value={Math.round(activeRules.releaseBelowPct * 100)}
                onCommit={(p) => updateSet({ releaseBelowPct: p / 100 })} />
            </Rule>
            <Rule label="Max seats per class" hint="Most seats sold per class" changed={was("maxSeats", String)}>
              <div className="flex items-center gap-2">
                <StepBtn label="Fewer seats" onClick={() => updateSet({ maxSeats: Math.max(1, activeRules.maxSeats - 1) })}>−</StepBtn>
                <span className="w-8 text-center t-mono t-h3 text-ink">{activeRules.maxSeats}</span>
                <StepBtn label="More seats" onClick={() => updateSet({ maxSeats: Math.min(20, activeRules.maxSeats + 1) })}>+</StepBtn>
              </div>
            </Rule>
            <Rule label="Never release" hint="Times you never discount" last>
              <NeverRelease value={draft.rules.neverRelease} onChange={(nr) => change({ ...draft, rules: { ...draft.rules, neverRelease: nr } })} />
            </Rule>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---- Start from your week: patterns we found, or one the owner describes ------------------

function StartFromWeek({ patterns, draft, week, pointValueUsd, canAdd, onApply, onReview }: {
  patterns: SetProposal[]; draft: Draft; week: WeeklySlot[]; pointValueUsd: number; canAdd: boolean;
  onApply: (p: SetProposal) => string; onReview: (setId: string) => void;
}) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  // Suggestions the owner turned into rule sets, so the card can say where they went and what's next.
  const [added, setAdded] = useState<{ id: string; setId: string; name: string; n: number }[]>([]);
  const apply = (p: SetProposal) => {
    const setId = onApply(p);
    setAdded((a) => [...a, { id: p.id, setId, name: p.name, n: p.keys.length }]);
  };
  const live = added.filter((a) => draft.sets.some((x) => x.id === a.setId));
  const shown = patterns.filter((p) => !dismissed.has(p.id) && !live.some((a) => a.id === p.id));

  return (
    <div className="@container rounded-[24px] border border-hairline p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[18px] font-medium tracking-[-0.2px] text-ink">Classes that sell differently</h3>
          <p className="t-small text-muted">The concierge spotted these in your bookings. Give them their own rules, or skip.</p>
        </div>
        <DescribeSet label="Describe your own" prompt="Which of my classes sell differently from the rest and should get their own rules?" />
      </div>

      {live.length > 0 && (
        <div className="mt-4 flex flex-col gap-2">
          {live.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface px-5 py-3">
              <p className="flex items-center gap-2 t-body text-ink">
                <span aria-hidden className="grid h-5 w-5 place-items-center rounded-full bg-primary t-label text-on-primary">✓</span>
                Added &ldquo;{a.name}&rdquo; with {a.n} {a.n === 1 ? "class" : "classes"}. Check its rules.
              </p>
              <Button variant="secondary" onClick={() => onReview(a.setId)}>Review rules</Button>
            </div>
          ))}
        </div>
      )}
      {shown.length > 0 && (
        <div className="mt-4 flex flex-col gap-3">
          {shown.map((p) => (
            <ProposalCard key={p.id} p={p} draft={draft} week={week} pointValueUsd={pointValueUsd} canAdd={canAdd}
              onApply={() => apply(p)} onDismiss={() => setDismissed((d) => new Set(d).add(p.id))} />
          ))}
        </div>
      )}
      {shown.length === 0 && patterns.length === 0 && live.length === 0 && (
        <p className="mt-4 t-small text-muted">Your classes sell about the same right now.</p>
      )}

    </div>
  );
}

/**
 * No chat on the page itself (2026-12-13 review: "it should always branch off into the concierge"): this opens the
 * concierge with the rule-set question, where the owner describes it in their own words and confirms the set.
 */
function DescribeSet({ label, prompt }: { label: string; prompt: string }) {
  const c = useConcierge();
  return (
    <Button type="button" size="lg" variant="secondary" onClick={() => { c.setOpen(true); c.setContext({ title: "Rule sets", sub: "Manage Open Seats" }); c.ask(prompt, { title: "Rule sets", sub: "Manage Open Seats" }); }}>
      <IconMessage size={16} />{label}
    </Button>
  );
}

function ProposalCard({ p, draft, week, pointValueUsd, canAdd, onApply, onDismiss }: {
  p: SetProposal; draft: Draft; week: WeeklySlot[]; pointValueUsd: number; canAdd: boolean; onApply: () => void; onDismiss: () => void;
}) {
  const std = pickSet(draft.rules);
  const money = (pts: number) => usd(Math.round(pts * pointValueUsd));
  const labels = week.filter((s) => p.keys.includes(s.key)).map((s) => `${SHORT_DAY[s.dow]} ${hourLabel(s.hour)} ${s.title}`);
  const refine = `Help me adjust the suggested rule set "${p.name}". It covers ${labels.join(", ")}. ${p.observation} ` +
    `It proposes up to ${p.rules.maxSeats} seats, a ${money(p.rules.floorPoints)} floor, on sale ${p.rules.releaseWindowHours}h before, and stopping at ${Math.round(p.rules.releaseBelowPct * 100)}% full.`;
  return (
    <div className={`grid gap-x-10 gap-y-6 rounded-[20px] p-6 @3xl:grid-cols-[minmax(0,1fr)_auto] ${suggestedBox}`}>
      <div className="flex min-w-0 flex-col">
        <span className="mb-3 self-start"><SuggestedTag /></span>
        <p className="text-[18px] font-medium tracking-[-0.2px] text-ink">{p.observation}</p>
        <p className="mt-1 t-small text-muted">Suggested rule set: {p.name}</p>

        <div className="mt-6 flex flex-col gap-4">
          {p.rules.releaseWindowHours !== std.releaseWindowHours && <WindowViz hours={p.rules.releaseWindowHours} was={std.releaseWindowHours} />}
          {p.rules.maxSeats !== std.maxSeats && <SeatsViz seats={p.rules.maxSeats} was={std.maxSeats} />}
          {Math.abs(p.rules.releaseBelowPct - std.releaseBelowPct) > 1e-9 && <CapViz pct={p.rules.releaseBelowPct} was={std.releaseBelowPct} />}
          {p.rules.floorPoints !== std.floorPoints && (
            <VizRow label="Lowest price" value={money(p.rules.floorPoints)}>
              <span className="t-label leading-5 text-muted">Standard {money(std.floorPoints)}</span>
            </VizRow>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-7">
          <Button onClick={onApply} disabled={!canAdd} title={canAdd ? undefined : `Up to ${MAX_SETS} rule sets`}>Add as rule set</Button>
          <AskConcierge label="Refine with concierge" prompt={refine} about={{ title: p.name, sub: "Suggested rule set" }} />
          <Button variant="ghost" onClick={onDismiss}>Dismiss</Button>
        </div>
      </div>

      <MiniWeek week={week} picked={p.keys} offered={draft.slots} />
    </div>
  );
}

/**
 * A compact week calendar: days across, class times down, one small block per class. The group's classes are
 * solid green (dashed when not on Open Seats yet); the rest of the week is faint. Hover a block for its details.
 */
function MiniWeek({ week, picked, offered }: { week: WeeklySlot[]; picked: string[]; offered: string[] }) {
  const hours = [...new Set(week.map((s) => s.hour))].sort((a, b) => a - b);
  const on = new Set(picked), live = new Set(offered);
  const cols = { gridTemplateColumns: "2.75rem repeat(7, 1.75rem)" };
  return (
    <div className="flex w-fit flex-col gap-3 self-start rounded-xl bg-secondary/50 p-3" role="img"
      aria-label={`Week calendar. In this group: ${week.filter((s) => on.has(s.key)).map((s) => `${DAY_NAMES[s.dow]} ${hourLabel(s.hour)} ${s.title}`).join(", ")}`}>
      <div className="grid gap-1" style={cols}>
        <span />
        {WEEK.map((d) => <span key={d} className="text-center t-label text-muted">{SHORT_DAY[d]}</span>)}
        {hours.map((h) => (
          <div key={h} className="contents">
            <span className="self-center pe-1 text-end t-label tabular-nums text-muted">{hourLabel(h)}</span>
            {WEEK.map((d) => {
              const s = week.find((w) => w.dow === d && w.hour === h);
              if (!s) return <span key={d} className="h-5 rounded-[5px] bg-surface/70" />;
              const hit = on.has(s.key);
              const look = !hit ? "bg-[#e1e4e6]" : live.has(s.key) ? "bg-primary" : "border border-dashed border-blue bg-sky-tint";
              return <span key={d} title={`${DAY_NAMES[s.dow]} ${hourLabel(s.hour)} · ${s.title} · usually ${s.avgFillPct ?? "?"}% full`} className={`h-5 rounded-[5px] ${look}`} />;
            })}
          </div>
        ))}
      </div>
      <Legend items={[
        { label: "In this group", color: GREEN },
        { label: "Other classes", color: "#e1e4e6" },
      ]} />
    </div>
  );
}

function VizRow({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div className="grid items-start gap-x-4" style={{ gridTemplateColumns: "7.5rem minmax(0, 1fr) 6.5rem" }}>
      <span className="t-small leading-5 text-ink">{label}</span>
      <div className="flex min-w-0 items-start">{children}</div>
      <span className="text-end t-body leading-5 tabular-nums text-ink">{value}</span>
    </div>
  );
}

/** When seats go on sale: a bar back from class time; the tick is Standard. */
/** A bar with a labeled tick for Standard's value, so the comparison reads without a legend. */
function TickBar({ fillFrom, fillTo, tick, tickLabel }: { fillFrom: number; fillTo: number; tick: number; tickLabel: string }) {
  return (
    <div className="relative flex-1 pt-1 pb-5">
      <div className="relative h-2 rounded-full bg-secondary">
        <span className="absolute inset-y-0 rounded-full" style={{ left: `${fillFrom * 100}%`, right: `${(1 - fillTo) * 100}%`, background: INK }} />
        <span className="absolute -inset-y-1 w-px bg-[#717171]" style={{ left: `${tick * 100}%` }} />
      </div>
      <span className="absolute top-4 -translate-x-1/2 whitespace-nowrap t-label text-muted" style={{ left: `${tick * 100}%` }}>{tickLabel}</span>
    </div>
  );
}

/** When seats go on sale: the bar runs from that point to class time; the tick is Standard. */
function WindowViz({ hours, was }: { hours: number; was: number }) {
  const max = Math.max(72, hours, was);
  return (
    <VizRow label="On sale" value={`${hours}h before`}>
      <TickBar fillFrom={1 - hours / max} fillTo={1} tick={1 - was / max} tickLabel={`Standard ${was}h`} />
    </VizRow>
  );
}

/** Seats offered at the Open Seats price: one dot per seat; the ones beyond Standard are green, ones taken away hollow. */
function SeatsViz({ seats, was }: { seats: number; was: number }) {
  const diff = seats - was;
  return (
    <VizRow label="Seats offered" value={`${seats} seats`}>
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: Math.max(seats, was) }, (_, i) => (
            <span key={i} className="h-3 w-3 rounded-full"
              style={i < Math.min(seats, was) ? { background: INK } : i < seats ? { background: OLIVE } : { border: `1.5px solid ${SOFT}` }} />
          ))}
        </div>
        <span className="t-label text-muted">Standard {was}, {diff > 0 ? <span className="text-[#000a14]">{diff} more</span> : `${-diff} fewer`} here</span>
      </div>
    </VizRow>
  );
}

/** Stop offering seats once the class is this full: the bar is capacity, the tick is Standard. */
function CapViz({ pct, was }: { pct: number; was: number }) {
  return (
    <VizRow label="Stop selling at" value={`${Math.round(pct * 100)}% full`}>
      <TickBar fillFrom={0} fillTo={pct} tick={was} tickLabel={`Standard ${Math.round(was * 100)}%`} />
    </VizRow>
  );
}

// ---- Your week: off-peak days and the classes on Open Seats -------------------------------

function blocked(rules: Rules, s: WeeklySlot) {
  return rules.neverRelease.some((b) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour);
}

function WeekCard({ week, draft, onChange, spot, onOpenSet, pointValueUsd }: {
  week: WeeklySlot[]; draft: Draft; onChange: (d: Draft) => void; spot: string | null; onOpenSet: (id: string) => void; pointValueUsd: number;
}) {
  const picked = new Set(draft.slots);
  const days = WEEK.map((dow) => ({ dow, list: week.filter((s) => s.dow === dow) }));
  const offPeak = week.filter((s) => s.offPeak);
  const bestBets = week.filter((s) => s.bestBet);
  const isOn = (s: WeeklySlot) => picked.has(s.key) && !blocked(draft.rules, s);

  // Picking a class inside a never-release time takes that time off the never-release list.
  function pick(keys: string[]) {
    const add = week.filter((s) => keys.includes(s.key));
    const neverRelease = draft.rules.neverRelease.filter((b) => !add.some((s) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
    onChange({ ...draft, rules: { ...draft.rules, neverRelease }, slots: [...new Set([...draft.slots, ...keys])] });
  }
  // What the owner switched this visit. It stays listed under the week, with Undo, after the panel closes
  // (2026-12-13 review: the toggle "feels ephemeral because when you exit out, it's gone").
  const [log, setLog] = useState<{ key: string; on: boolean; at: number }[]>([]);
  const toggle = (s: WeeklySlot) => {
    const turningOn = !isOn(s);
    setLog((l) => [{ key: s.key, on: turningOn, at: Date.now() }, ...l.filter((x) => x.key !== s.key)].slice(0, 6));
    if (turningOn) pick([s.key]); else onChange({ ...draft, slots: draft.slots.filter((k) => k !== s.key) });
  };

  // Same side panel as the guest profile: beside the calendar on wide screens, over it on narrow ones.
  const [selKey, setSelKey] = useState<string | null>(null);
  // Edit mode: tapping a class adds it to or removes it from Open Seats instead of opening its details.
  const [editing, setEditing] = useState(false);
  // The last class stays rendered while the panel slides shut.
  const [shownKey, setShownKey] = useState<string | null>(null);
  const open = selKey != null;
  const sel = week.find((s) => s.key === (selKey ?? shownKey)) ?? null;
  const openSel = selKey ? week.find((s) => s.key === selKey) : null;
  useOnScreen(openSel ? { title: `${SHORT_DAY[openSel.dow]} ${hourLabel(openSel.hour)} ${openSel.title}`, sub: "Class on your week" } : null);
  const choose = (key: string) => { const next = selKey === key ? null : key; setSelKey(next); if (next) setShownKey(next); };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setSelKey(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  return (
    <div className="flex items-stretch">
      <div className={`${card} @container min-w-0 flex-1 p-5 sm:p-7`}>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <CardTitle>Your week</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Simulated what="Simulated studio data" />
            <Button variant={editing ? "primary" : "secondary"} aria-pressed={editing}
              onClick={() => { setEditing(!editing); setSelKey(null); }}>{editing ? "Done" : "Edit classes"}</Button>
            <Button variant="secondary" disabled={offPeak.every(isOn)} onClick={() => pick(offPeak.map((s) => s.key))}>Pick all off-peak</Button>
            {bestBets.length > 0 && (
              <Button variant="secondary" disabled={bestBets.every(isOn)} onClick={() => pick(bestBets.map((s) => s.key))}>Pick {bestBets.length} best bets</Button>
            )}
          </div>
        </div>

        {/* One panel per day, all seven on screen. Every chip is the same size, every gap 8px. */}
        <div className="grid grid-cols-2 gap-2 @md:grid-cols-4 @2xl:grid-cols-7">
          {days.map((d) => (
            <div key={d.dow} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-secondary/50 p-2">
              <p className="flex h-7 items-center px-2 t-small font-[460] text-ink @3xl:px-2.5">{SHORT_DAY[d.dow]}</p>
              {d.list.length === 0
                ? <p className="flex h-[4.75rem] items-center justify-center rounded-xl border border-dashed border-hairline t-label text-muted">No classes</p>
                : d.list.map((s) => {
                  const set = setOfSlot(draft, s.key);
                  return <ClassChip key={s.key} s={s} on={isOn(s)} setColor={colorOf(draft, set)} picked={selKey === s.key} editing={editing}
                    dim={spot != null && !(isOn(s) && set === spot)} lit={spot != null && isOn(s) && set === spot}
                    onClick={() => editing ? toggle(s) : choose(s.key)} />;
                })}
            </div>
          ))}
        </div>

        <div className="mt-5">
          <Legend items={[
            { label: "On Open Seats", color: GREEN },
            { label: "Suggested: best bet", color: "#99d5ff" },
            { label: "Off-peak", color: "#e6f4ff" },
            { label: "Not on Open Seats", color: SOFT, dashed: true },
          ]} />
        </div>
        {log.length > 0 && (
          <div className="mt-5 flex flex-col gap-1.5 border-t border-hairline pt-4" aria-live="polite">
            <p className="t-label text-muted">Changed this visit · saved</p>
            {log.map((x) => {
              const s = week.find((w) => w.key === x.key);
              if (!s) return null;
              return (
                <div key={x.key} className="flex flex-wrap items-center gap-2 t-small text-ink">
                  <span aria-hidden className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${x.on ? "bg-primary text-on-primary" : "bg-secondary text-muted"}`}>{x.on ? "✓" : "–"}</span>
                  {x.on ? "Added" : "Took off"} {SHORT_DAY[s.dow]} {hourLabel(s.hour)} {s.title} {x.on ? "to" : "from"} Open Seats
                  <button onClick={() => { setLog((l) => l.filter((y) => y.key !== x.key)); if (x.on) onChange({ ...draft, slots: draft.slots.filter((k) => k !== s.key) }); else pick([s.key]); }}
                    className="ms-1 t-small text-muted underline underline-offset-2 hover:text-ink">Undo</button>
                  <button onClick={() => choose(s.key)} className="t-small text-muted underline underline-offset-2 hover:text-ink">Open</button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div aria-hidden onClick={() => setSelKey(null)}
        className={`fixed inset-0 z-40 bg-[rgba(22,22,22,0.18)] transition-opacity duration-300 lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
      <div inert={!open}
        className={`lg:relative lg:shrink-0 lg:overflow-x-clip lg:transition-[width] lg:duration-500 lg:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? "lg:w-[396px]" : "lg:w-0"}`}>
        <div className={`fixed inset-y-0 right-0 z-50 w-full max-w-[420px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:absolute lg:inset-y-0 lg:left-0 lg:z-auto lg:ml-4 lg:w-[380px] lg:max-w-none lg:transition-opacity lg:duration-300 ${open ? "translate-x-0 lg:opacity-100" : "translate-x-full lg:translate-x-0 lg:opacity-0"}`}>
          {sel && (
            <ClassPanel key={sel.key} s={sel} week={week} draft={draft} on={isOn(sel)} isBlocked={blocked(draft.rules, sel)} pointValueUsd={pointValueUsd}
              onToggle={() => toggle(sel)} onOpenSet={(id) => { setSelKey(null); onOpenSet(id); }} onClose={() => setSelKey(null)} />
          )}
        </div>
      </div>
    </div>
  );
}

/** One weekly class in the calendar: just its time and name. Its look says whether it's on Open Seats or worth adding. */
function ClassChip({ s, on, setColor, picked, editing, dim, lit, onClick }: {
  s: WeeklySlot; on: boolean; setColor: string | null; picked: boolean; editing: boolean; dim: boolean; lit: boolean; onClick: () => void;
}) {
  // On = solid ink (planned). Best bet = the concierge's suggestion look (sky dashed). Off-peak = a pale sky hint.
  const look = on
    ? "border-primary bg-primary text-on-primary"
    : s.bestBet
      ? "border-dashed border-sky bg-sky-soft text-ink hover:bg-sky-tint"
      : s.offPeak
        ? "border-[#e6f4ff] bg-[#f4faff] text-ink hover:bg-sky-tint"
        : "border-dashed border-hairline bg-surface text-ink hover:bg-secondary";
  return (
    <button type="button" onClick={onClick} {...(editing ? { role: "checkbox", "aria-checked": on } : { "aria-expanded": picked })}
      aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour)}${on ? ", on Open Seats" : s.bestBet ? ", best bet" : s.offPeak ? ", off-peak" : ""}`}
      className={`flex h-[4.75rem] min-w-0 flex-col gap-1 rounded-xl border px-2 py-2 text-left @3xl:px-2.5 transition-[opacity,transform,colors] duration-200 ${look} ${dim ? "opacity-30" : ""} ${lit ? "-translate-y-0.5" : ""} ${picked || lit ? "outline-2 outline-offset-2 outline-[#202223]" : ""}`}>
      <span className="flex h-4 items-center gap-1 t-label tabular-nums opacity-80">
        {hourLabel(s.hour)}
        {editing
          ? <span aria-hidden className={`ms-auto grid h-4 w-4 place-items-center rounded-[5px] text-[11px] ${on ? "bg-on-primary text-ink" : "border-[1.5px] border-current opacity-50"}`}>{on ? "✓" : ""}</span>
          : on && setColor && <span aria-hidden className="ms-auto h-2 w-2 rounded-full" style={{ background: setColor }} />}
      </span>
      <span lang="en" className="line-clamp-2 text-[13px] leading-[1.25] hyphens-auto @3xl:t-small">{s.title}</span>
    </button>
  );
}

/**
 * The class picked in the calendar, in a side panel like the guest profile: where it stands, the numbers behind
 * the suggestion, the rules it would follow, and what to do with it.
 */
function ClassPanel({ s, week, draft, on, isBlocked, pointValueUsd, onToggle, onOpenSet, onClose }: {
  s: WeeklySlot; week: WeeklySlot[]; draft: Draft; on: boolean; isBlocked: boolean; pointValueUsd: number;
  onToggle: () => void; onOpenSet: (id: string) => void; onClose: () => void;
}) {
  const setId = setOfSlot(draft, s.key), setName = setNameIn(draft, setId), setColor = colorOf(draft, setId);
  const rules = { ...setRulesOf(draft, setId), ...(draft.assign[s.key]?.overrides ?? {}) };
  const known = week.filter((w) => w.avgFillPct != null);
  const weekAvg = known.length ? Math.round(known.reduce((a, w) => a + (w.avgFillPct ?? 0), 0) / known.length) : null;
  const rank = s.avgFillPct == null ? null : [...known].sort((a, b) => (a.avgFillPct ?? 0) - (b.avgFillPct ?? 0)).findIndex((w) => w.key === s.key) + 1;
  const ord = (n: number) => n === 1 ? "emptiest" : `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"} emptiest`;

  const verdict = s.bestBet ? "Worth putting on Open Seats"
    : s.offPeak ? "Could use a few more people"
      : (s.avgFillPct ?? 0) >= 70 ? "Fills on its own" : "Fills about average";
  const reasons: string[] = [];
  if (s.avgFillPct != null && weekAvg != null) reasons.push(`Usually ${s.avgFillPct}% full, against ${weekAvg}% across your week.`);
  if (rank != null) reasons.push(`Your ${ord(rank)} class of ${known.length}.`);
  if (s.offPeak) reasons.push(/^usually|^new/i.test(s.why) ? "Off-peak: a quieter time, when fewer people look for classes." : `Off-peak (${s.why.toLowerCase()}): fewer people look for classes then.`);
  if (s.bestBet) reasons.push("Off-peak and under 40% full: the classes Open Seats fills best.");
  if (!s.offPeak && (s.avgFillPct ?? 0) >= 70) reasons.push("Discounting seats here would mostly give away seats you'd sell anyway.");
  if (s.avgFillPct == null) reasons.push("New class: no fill history yet.");

  const stats = [
    { v: s.avgFillPct == null ? "New" : `${s.avgFillPct}%`, l: "usually full" },
    { v: s.currentFillPct == null ? "—" : `${s.currentFillPct}%`, l: "next class" },
    { v: usd(s.cashPrice), l: "drop-in" },
  ];
  const ruleRows = [
    { l: "Lowest price", v: usd(Math.round(rules.floorPoints * pointValueUsd)) },
    { l: "On sale", v: `${rules.releaseWindowHours}h before` },
    { l: "Stops at", v: `${Math.round(rules.releaseBelowPct * 100)}% full` },
    { l: "Seats", v: `Up to ${rules.maxSeats}` },
  ];

  return (
    <aside aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour)}`}
      className="relative flex h-full flex-col gap-6 overflow-y-auto rounded-l-[24px] bg-[#f3f4f5] p-6 shadow-[0_16px_48px_rgba(0,0,0,0.14)] lg:rounded-[24px] lg:shadow-none">
      <button onClick={onClose} aria-label="Close class details"
        className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-surface text-ink transition-transform duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] hover:scale-110">
        <IconClose size={16} />
      </button>

      <div className="flex flex-col gap-3 pe-10">
        <p className="flex items-center gap-1.5 t-small tabular-nums text-muted">
          {DAY_NAMES[s.dow]} {hourLabel(s.hour)}
          {(s.bestBet || s.offPeak) && <><span aria-hidden>·</span><span className="text-blue">{s.bestBet ? "Suggested: best bet" : "Off-peak"}</span></>}
        </p>
        <h2 className="-mt-2 flex items-center gap-1 text-[24px] leading-[1.2] tracking-[-0.4px] text-ink">
          {s.title}
          <AskConcierge variant="icon" about={{ title: `${SHORT_DAY[s.dow]} ${hourLabel(s.hour)} ${s.title}`, sub: "Class on your week" }} prompt={`Should ${s.title} on ${DAY_NAMES[s.dow]} ${hourLabel(s.hour)} be on Open Seats? ${reasons.join(" ")}${on ? ` It's on, following ${setName}.` : ""}`} />
        </h2>
      </div>
      <button type="button" role="switch" aria-checked={on} onClick={onToggle}
        className="-mt-2 flex items-center justify-between gap-4 rounded-[20px] bg-surface px-4 py-3.5 text-left transition-colors hover:bg-white/70">
        <span className="min-w-0">
          <span className="block t-body text-ink">On Open Seats</span>
          <span className="mt-0.5 block t-label text-muted">
            {on ? `Selling empty seats under ${setName} rules` : isBlocked ? "In a never-release time. Turning on removes it." : "Not selling seats in this class"}
          </span>
        </span>
        <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full transition-colors" style={{ background: on ? GREEN : SOFT }}>
          <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${on ? "translate-x-4" : ""}`} />
        </span>
      </button>

      <div className="grid grid-cols-3 gap-2">
        {stats.map((x) => (
          <div key={x.l} className="rounded-[20px] bg-surface p-3.5">
            <span className="block truncate t-mono text-[18px] leading-tight text-ink">{x.v}</span>
            <span className="mt-1 block t-label text-muted">{x.l}</span>
          </div>
        ))}
      </div>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <h3 className="flex items-center gap-1.5 text-[17px] font-[460] text-ink">
          {verdict}
        </h3>
        {s.avgFillPct != null && weekAvg != null && (
          <div className="flex flex-col gap-2 rounded-[20px] bg-surface p-3.5">
            {[{ l: "This class", v: s.avgFillPct, c: s.bestBet || s.offPeak ? OLIVE : INK }, { l: "Your week", v: weekAvg, c: SOFT }].map((b) => (
              <div key={b.l} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3">
                <span className="t-label text-muted">{b.l}</span>
                <span className="h-2 rounded-full bg-secondary"><span className="block h-2 rounded-full" style={{ width: `${b.v}%`, background: b.c }} /></span>
                <span className="text-end t-label tabular-nums text-ink">{b.v}%</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="flex items-center gap-2 text-[17px] font-[460] text-ink">
            Rules
            <span className="inline-flex items-center gap-1.5 t-small font-normal text-muted">
              <span aria-hidden className="h-2 w-2 rounded-full" style={setColor ? { background: setColor } : { border: `1.5px solid ${SOFT}` }} />{setName}
            </span>
          </h3>
          <Button variant="secondary" onClick={() => onOpenSet(setId)}>Edit rules</Button>
        </div>
        <button type="button" onClick={() => onOpenSet(setId)} aria-label={`Edit ${setName} rules`} className="group grid grid-cols-2 gap-2 text-left">
          {ruleRows.map((r) => (
            <span key={r.l} className="rounded-[20px] bg-surface p-3.5 transition-colors group-hover:bg-white/60">
              <span className="block t-label text-muted">{r.l}</span>
              <span className="mt-1 block t-body tabular-nums text-ink">{r.v}</span>
            </span>
          ))}
        </button>
      </section>

    </aside>
  );
}

/**
 * Under the rule set tabs: every class in the week as a checkable tile, ticked when it follows this set. Ticking
 * a class moves it here (and puts it on Open Seats if it wasn't). Unticking sends it back to Standard, or, from
 * Standard, takes it off Open Seats. Moving a class drops any one-class tweaks it had.
 */
function SetClasses({ week, draft, setId, setName, onChange }: {
  week: WeeklySlot[]; draft: Draft; setId: string; setName: string; onChange: (d: Draft) => void;
}) {
  const isStd = setId === STANDARD;
  const isOn = (s: WeeklySlot) => draft.slots.includes(s.key) && !blocked(draft.rules, s);
  const inSet = (s: WeeklySlot) => isOn(s) && setOfSlot(draft, s.key) === setId;
  const ordered = [...week].sort((x, y) => WEEK.indexOf(x.dow) - WEEK.indexOf(y.dow) || x.hour - y.hour);
  const count = ordered.filter(inSet).length;

  function toggle(s: WeeklySlot) {
    if (inSet(s)) {
      if (isStd) onChange({ ...draft, slots: draft.slots.filter((k) => k !== s.key) });
      else onChange({ ...draft, assign: { ...draft.assign, [s.key]: { set: STANDARD, overrides: {} } } });
      return;
    }
    // Same as picking a class in Your week: a never-release time that covers it goes.
    const neverRelease = draft.rules.neverRelease.filter((b) => !(b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
    onChange({
      ...draft, rules: { ...draft.rules, neverRelease }, slots: [...new Set([...draft.slots, s.key])],
      assign: { ...draft.assign, [s.key]: { set: setId, overrides: {} } },
    });
  }

  return (
    <div className="-mt-1 mb-6 rounded-2xl border border-hairline p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="t-body font-[460] text-ink">Classes <span className="tabular-nums font-normal text-muted">{count} of {week.length}</span></p>
        <p className="t-small text-muted">
          {isStd ? "Untick to take a class off Open Seats" : "Untick to move a class back to Standard"}
        </p>
      </div>
      {/* The same week calendar as Your week, as checkboxes. */}
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-4 @2xl:grid-cols-7">
        {WEEK.map((dow) => {
          const list = ordered.filter((s) => s.dow === dow);
          return (
            <div key={dow} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-secondary/50 p-2">
              <p className="flex h-7 items-center px-2 t-small font-[460] text-ink">{SHORT_DAY[dow]}</p>
              {list.length === 0 && <p className="flex h-[4.75rem] items-center justify-center rounded-xl border border-dashed border-hairline t-label text-muted">No classes</p>}
              {list.map((s) => {
                const on = inSet(s);
                const from = setOfSlot(draft, s.key), color = colorOf(draft, from);
                const status = on ? null : !isOn(s) ? "Not on Open Seats" : `In ${setNameIn(draft, from)}`;
                return (
                  <button key={s.key} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(s)} title={status ?? undefined}
                    aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour)}${status ? `, ${status}` : ""}`}
                    className={`flex h-[4.75rem] min-w-0 flex-col gap-1 rounded-xl border px-2 py-2 text-left transition-colors @3xl:px-2.5 ${on ? "border-[#000a14] bg-[#000a14] text-on-primary" : isOn(s) ? "border-hairline bg-surface text-ink hover:bg-secondary" : "border-dashed border-hairline bg-surface text-ink hover:bg-secondary"}`}>
                    <span className="flex h-4 items-center gap-1 t-label tabular-nums opacity-80">
                      {hourLabel(s.hour)}
                      {!on && isOn(s) && <span aria-hidden className="h-2 w-2 rounded-full" style={color ? { background: color } : { border: `1.5px solid ${SOFT}` }} />}
                      <span aria-hidden className={`ms-auto grid h-4 w-4 place-items-center rounded-[5px] text-[11px] ${on ? "bg-on-primary text-ink" : "border-[1.5px] border-current opacity-50"}`}>{on ? "✓" : ""}</span>
                    </span>
                    <span lang="en" className="line-clamp-2 text-[13px] leading-[1.25] hyphens-auto @3xl:t-small">{s.title}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="mt-4">
        <Legend items={[
          { label: `In ${setName}`, color: GREEN },
          { label: "In another rule set (its color)", color: SOFT },
          { label: "Not on Open Seats", color: SOFT, dashed: true },
        ]} />
      </div>
    </div>
  );
}

// ---- Rules ---------------------------------------------------------------------------------

/** A rule set in words, for questions to the concierge. */
function setLabel(name: string, r: Rules, pointValueUsd: number) {
  return `"${name}" has a ${usd(Math.round(r.floorPoints * pointValueUsd))} floor, opens ${r.releaseWindowHours}h before class, releases below ${Math.round(r.releaseBelowPct * 100)}% full, up to ${r.maxSeats} seats`;
}

/** One rule. When it differs from what's saved, it says what it was and offers to put it back. */
function Rule({ label, hint, children, suggestion, last, ask, changed }: {
  label: string; hint: string; children: ReactNode; suggestion?: ReactNode; last?: boolean; ask?: string;
  changed?: { was: string; undo: () => void } | undefined;
}) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-5 first:pt-0 ${last ? "pb-0" : "border-b border-hairline"}`}>
      <div className="min-w-[180px] flex-1">
        <p className="flex items-center gap-0.5 t-body font-[460] text-ink">{label}{ask && <AskConcierge prompt={ask} variant="icon" />}</p>
        <p className="t-small text-muted">{hint}</p>
        {changed && (
          <p className="mo-fade-in mt-1.5 flex flex-wrap items-center gap-x-2 t-small text-muted">
            <span>Was <span className="tabular-nums">{changed.was}</span></span>
            <button type="button" onClick={changed.undo} className="text-ink underline underline-offset-2 hover:text-positive">Undo</button>
          </p>
        )}
      </div>
      <div key={changed ? `was-${changed.was}` : "same"} className={changed ? "mo-changed rounded-full" : ""}>{children}</div>
      {suggestion && <div className="basis-full">{suggestion}</div>}
    </div>
  );
}

/** A typed number with a unit. Keeps what the owner types; commits only values inside the limits. */
function NumberField({ label, unit, prefix, min, max, value, onCommit }: { label: string; unit: string; prefix?: string; min: number; max: number; value: number; onCommit: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(value);
  const n = Number(shown);
  const bad = shown.trim() === "" || !Number.isFinite(n) || n < min || n > max;
  return (
    <div className="flex flex-col items-end gap-1">
      <label className={`flex h-11 min-w-[5.5rem] cursor-text items-center justify-center rounded-full border bg-surface px-4 t-body tabular-nums text-ink transition-colors focus-within:border-primary ${bad ? "border-warning" : "border-hairline"}`}>
        {prefix && <span className="text-muted">{prefix}</span>}
        <input aria-label={label} aria-invalid={bad} inputMode="numeric" type="number" min={min} max={max} step={1} value={shown}
          onFocus={() => { setText(String(value)); setFocused(true); }} onBlur={() => setFocused(false)}
          onChange={(e) => { setText(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() !== "" && v >= min && v <= max) onCommit(Math.round(v)); }}
          style={{ width: `${Math.max(1, shown.length) + 0.25}ch` }}
          className="bg-transparent text-center outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
        {unit && <span className="ms-0.5 text-muted">{unit}</span>}
      </label>
      {bad && <span className="t-label text-warning">{prefix}{min}–{prefix}{max}{unit}</span>}
    </div>
  );
}

/** A suggestion drawn from the studio's own data, one tap to use. Callers leave it out once it is in use. */
function Suggest({ s, format, onApply }: { s: Suggestion; format: (v: number) => string; onApply: (v: number) => void }) {
  return (
    <div className={`rounded-2xl px-4 py-3 ${suggestedBox}`}>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className="flex items-center gap-2 t-small font-medium text-ink">
          <SuggestedTag label={format(s.value)} />
        </p>
        <Button variant="secondary" onClick={() => onApply(s.value)}>Use {format(s.value)}</Button>
      </div>
      <p className="mt-1 max-w-[60ch] t-small text-muted [text-wrap:pretty]">{s.why}</p>
    </div>
  );
}

function StepBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full bg-secondary t-h3 text-ink hover:bg-secondary-hover">{children}</button>;
}

/** A select with its arrow drawn inset from the rounded edge. */
function Chevron({ children }: { children: ReactNode }) {
  return (
    <span className="relative inline-flex items-center">
      {children}
      <IconChevron size={14} className="pointer-events-none absolute end-3.5 rotate-90 text-muted" />
    </span>
  );
}

function NeverRelease({ value, onChange }: { value: Rules["neverRelease"]; onChange: (v: Rules["neverRelease"]) => void }) {
  const [adding, setAdding] = useState(false);
  const [row, setRow] = useState({ dow: 6, startHour: 9, endHour: 12 });
  const sel = "h-9 appearance-none rounded-full border border-hairline bg-surface pl-3.5 pr-9 text-base text-ink";
  return (
    <div className="flex w-full flex-col items-start gap-2">
      <div className="flex flex-wrap gap-1.5">
        {value.length === 0 && !adding && <span className="t-small text-muted">None</span>}
        {value.map((b, i) => (
          <span key={i} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary pl-3.5 pr-1.5 t-small tabular-nums text-ink">
            {SHORT_DAY[b.dow]} {hourLabel(b.startHour)}–{hourLabel(b.endHour)}
            <button aria-label={`Remove ${DAY_NAMES[b.dow]} ${hourLabel(b.startHour)}`} onClick={() => onChange(value.filter((_, k) => k !== i))}
              className="grid h-6 w-6 place-items-center rounded-full hover:bg-secondary-hover"><IconClose size={14} /></button>
          </span>
        ))}
        {!adding && (
          <button onClick={() => setAdding(true)} className="inline-flex h-9 items-center gap-1 rounded-full border border-hairline px-3 t-small text-ink hover:bg-secondary">
            <IconPlus size={14} />Add
          </button>
        )}
      </div>
      {adding && (
        <div className="flex flex-wrap items-center gap-2">
          <Chevron><select aria-label="Day" className={sel} value={row.dow} onChange={(e) => setRow({ ...row, dow: Number(e.target.value) })}>
            {SHORT_DAY.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select></Chevron>
          <Chevron><select aria-label="From" className={sel} value={row.startHour} onChange={(e) => setRow({ ...row, startHour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
          </select></Chevron>
          <span className="t-small text-muted">to</span>
          <Chevron><select aria-label="To" className={sel} value={row.endHour} onChange={(e) => setRow({ ...row, endHour: Number(e.target.value) })}>
            {Array.from({ length: 24 }, (_, h) => h + 1).map((h) => <option key={h} value={h}>{h === 24 ? "midnight" : hourLabel(h)}</option>)}
          </select></Chevron>
          <Button disabled={row.startHour >= row.endHour} onClick={() => { onChange([...value, row]); setAdding(false); }}>Add</Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
        </div>
      )}
    </div>
  );
}
