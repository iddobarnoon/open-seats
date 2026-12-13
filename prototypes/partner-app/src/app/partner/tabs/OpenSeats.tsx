"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AskConcierge, useConcierge, useOnScreen } from "../concierge-context";
import { Badge, Button, suggestedBox } from "@/components/ui";
import { IconChevron, IconClose, IconMessage, IconPlus } from "@/components/icons";
import { DAY_NAMES, hourLabel, usd } from "@/lib/time";
import { card, CardTitle, dataChanged, Legend, SectionTitle, SOFT } from "../kit";
import { ScheduleEditor, useScheduleData } from "../schedule-editor";
import type { RulesView, Suggestion } from "@/lib/offering";
import type { SetProposal } from "@/lib/patterns";
import type { RuleSet, Rules, SetRules, SlotRule, WeeklySlot } from "@/lib/pricing";

const GREEN = "#000a14"; // Classes on Open Seats (solid ink, the "planned" look), and a group in the mini week
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const SHORT_DAY = DAY_NAMES.map((d) => d.slice(0, 3));

// Mirrors lib/pricing.ts (which is server-only): the default set's id and the cap on sets.
const STANDARD = "standard";
const MAX_SETS = 8;
// One color per rule set, in order. Standard has none: it's what every class starts on.
const SET_COLORS = ["#2f6aa3", "#99d5ff", "#17385a", "#6fa8d8", "#4a85c0", "#cfe6fb", "#1f4f80", "#8fa3b8"];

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
  const [active, setActive] = useState<string | null>(null);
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
  // The rule set the owner opened, or none: every set starts closed.
  const openId = active != null && (active === STANDARD || draft.sets.some((x) => x.id === active)) ? active : null;
  const activeId = openId ?? STANDARD;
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
    setActive(null);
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
    const neverRelease = d.rules.neverRelease.filter((b) => b.holiday || !adding.some((s) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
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
  const toPoints = (usdValue: number) => Math.round(usdValue / view.pointValueUsd);

  const body = (
    <>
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

      {/* Rules run the full width of the card. */}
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
        <Rule label="Discount until" hint="Stop selling discounted seats once a class is this full" changed={was("releaseBelowPct", (v) => `${Math.round(v * 100)}%`)}
          suggestion={Math.abs(activeRules.releaseBelowPct - suggest.releaseBelowPct.value) < 1e-6 ? undefined : <Suggest s={suggest.releaseBelowPct} format={(p) => `${Math.round(p * 100)}%`}
            onApply={(p) => updateSet({ releaseBelowPct: p })} />}>
          <NumberField label="Release below, percent full" unit="%" min={30} max={100} value={Math.round(activeRules.releaseBelowPct * 100)}
            onCommit={(p) => updateSet({ releaseBelowPct: p / 100 })} />
        </Rule>
        <Rule label="Max seats per class" hint="Most seats sold per class" changed={was("maxSeats", String)} last>
          <div className="flex items-center gap-2">
            <StepBtn label="Fewer seats" onClick={() => updateSet({ maxSeats: Math.max(1, activeRules.maxSeats - 1) })}>−</StepBtn>
            <span className="w-8 text-center t-mono t-h3 text-ink">{activeRules.maxSeats}</span>
            <StepBtn label="More seats" onClick={() => updateSet({ maxSeats: Math.min(30, activeRules.maxSeats + 1) })}>+</StepBtn>
          </div>
        </Rule>
      </div>
    </>
  );

  return (
    <section className="flex flex-col gap-6">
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

      <div id="your-rules" className={`${card} @container scroll-mt-6 p-5 sm:p-6`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <CardTitle ask={`Are my Open Seats rule sets right? ${[{ id: STANDARD, name: "Standard" }, ...draft.sets].map((x) => setLabel(x.name, { ...draft.rules, ...setRulesOf(draft, x.id) }, view.pointValueUsd)).join("; ")}.`}>Your rules</CardTitle>
          {draft.sets.length < MAX_SETS && (
            <Button variant="secondary" aria-expanded={creating} onClick={() => setCreating(!creating)}><IconPlus size={14} />New rule set</Button>
          )}
        </div>

        {creating && (
          <div className="mb-4 rounded-2xl border border-hairline bg-subtle-bg p-4 sm:p-5">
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

        {/* One row per rule set, closed until the owner opens it (2026-12-13 review: "don't show the rule until you click into it"). */}
        <div className="flex flex-col divide-y divide-hairline border-y border-hairline">
          {[{ id: STANDARD, name: "Standard" }, ...draft.sets].map((x) => {
            const isOpen = x.id === openId, color = colorOf(draft, x.id);
            const n = countIn(x.id);
            return (
              <div key={x.id}>
                <button type="button" aria-expanded={isOpen} onClick={() => setActive(isOpen ? null : x.id)}
                  onMouseEnter={() => setSpot(x.id)} onMouseLeave={() => setSpot(null)} onFocus={() => setSpot(x.id)} onBlur={() => setSpot(null)}
                  className="flex w-full items-center gap-3 py-4 text-left">
                  <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={color ? { background: color } : { border: "1.5px solid #6b6b6b" }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2 t-body font-medium text-ink">{x.name}<span className="t-small font-normal tabular-nums text-muted">{n} {n === 1 ? "class" : "classes"}</span></span>
                  </span>
                  <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}><IconChevron size={16} /></span>
                </button>
                {isOpen && <div className="mo-fade-in pb-6">{body}</div>}
              </div>
            );
          })}
        </div>
      </div>

      <Bundles studioId={studioId} />
    </section>
  );
}

/**
 * Class bundles (packs) set up by hand, in the same closed-row layout as Your rules: one row per bundle, its details
 * and controls when opened. "New bundle" opens the existing class-pack form.
 */
function Bundles({ studioId }: { studioId: string }) {
  const data = useScheduleData(studioId);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editor, setEditor] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function act(id: string, method: string, body?: unknown) {
    setBusy(id); setErr(null);
    const r = await fetch(`/api/partner/${studioId}/packs/${id}`, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    setBusy(null);
    if (!r.ok) { setErr((await r.json().catch(() => ({}))).error ?? "Something went wrong"); return; }
    dataChanged();
  }
  const packs = data?.packs ?? [];
  return (
    <div className={`${card} @container p-5 sm:p-6`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CardTitle>Bundles</CardTitle>
        <Button variant="secondary" disabled={!data} onClick={() => setEditor(true)}><IconPlus size={14} />New bundle</Button>
      </div>
      <div className="flex flex-col divide-y divide-hairline border-y border-hairline">
        {packs.length === 0 && <p className="py-4 t-small text-muted">{data ? "No bundles yet." : "Loading…"}</p>}
        {packs.map((p) => {
          const isOpen = openId === p.id, live = p.status === "live";
          return (
            <div key={p.id}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : p.id)} className="flex w-full items-center gap-3 py-4 text-left">
                <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${live ? "bg-blue-600" : "border-[1.5px] border-[#6b6b6b]"}`} />
                <span className="flex min-w-0 flex-1 items-baseline gap-2 t-body font-medium text-ink">
                  <span className="truncate">{p.name}</span>
                  <span className="t-small font-normal tabular-nums text-muted">{p.classCount} classes · {usd(p.priceUsd)}{live ? "" : " · paused"}</span>
                </span>
                <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-transform duration-200 ${isOpen ? "rotate-90" : ""}`}><IconChevron size={16} /></span>
              </button>
              {isOpen && (
                <div className="mo-fade-in flex flex-col gap-4 pb-6">
                  <div className="grid grid-cols-2 gap-2 @md:grid-cols-4">
                    {[
                      { l: "Per class", v: usd(p.quote.perClassUsd), s: `${p.quote.discountPct}% off ${usd(p.quote.dropInUsd)}` },
                      { l: "On Bilt", v: `${p.pointsPrice.toLocaleString()} pts`, s: `or ${usd(p.priceUsd)}` },
                      { l: "Valid for", v: `${p.validDays} days`, s: data?.audiences[p.audience] ?? "" },
                      { l: "Sold", v: String(p.sold), s: `about ${p.quote.buyers} likely buyers` },
                    ].map((x) => (
                      <div key={x.l} className="flex flex-col rounded-2xl bg-[#f3f4f5] px-4 py-3">
                        <span className="t-label text-muted">{x.l}</span>
                        <span className="t-body font-medium tabular-nums text-ink">{x.v}</span>
                        <span className="truncate t-label text-muted">{x.s}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" disabled={busy === p.id} onClick={() => void act(p.id, "PATCH", { status: live ? "paused" : "live" })}>{live ? "Pause" : "Resume"}</Button>
                    {p.sold === 0 && <Button variant="ghost" disabled={busy === p.id} onClick={() => void act(p.id, "DELETE")}>Delete</Button>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {err && <p className="mt-3 t-small text-warning" role="alert">{err}</p>}
      {data && editor && <ScheduleEditor studioId={studioId} data={data} open={{ mode: "pack", only: true }} onClose={() => setEditor(false)} />}
    </div>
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
    <div className="@container rounded-[24px] border border-hairline p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="t-h3 text-ink">Classes that sell differently</h3>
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

/**
 * One suggested rule set, shown as evidence rather than prose (2026-12-13 review: "should be almost all visual
 * evidence"): a short headline, every weekly class's fill with this group's classes in blue against the rest of the
 * week, and the rule changes as before-and-after tiles.
 */
function ProposalCard({ p, draft, week, pointValueUsd, canAdd, onApply, onDismiss }: {
  p: SetProposal; draft: Draft; week: WeeklySlot[]; pointValueUsd: number; canAdd: boolean; onApply: () => void; onDismiss: () => void;
}) {
  const [open, setOpen] = useState(false);
  const std = pickSet(draft.rules), r = p.rules;
  const money = (pts: number) => usd(Math.round(pts * pointValueUsd));
  const inGroup = new Set(p.keys);
  const slots = week.filter((s) => inGroup.has(s.key));
  const labels = slots.map((s) => `${SHORT_DAY[s.dow]} ${hourLabel(s.hour, s.minute)} ${s.title}`);
  const avgOf = (list: WeeklySlot[]) => {
    const f = list.map((s) => s.avgFillPct).filter((x): x is number => x != null);
    return f.length ? Math.round(f.reduce((x, y) => x + y, 0) / f.length) : null;
  };
  const fill = avgOf(slots), rest = avgOf(week.filter((s) => !inGroup.has(s.key)));
  const busy = fill != null && fill >= 60;
  // A specific title from the classes themselves (2026-12-13 review: "it should be specific like 'Fridays are in
  // demand, capture more value'"), never a generic one.
  const days = [...new Set(slots.map((s) => s.dow))];
  const dayPart = (h: number) => h < 12 ? "mornings" : h < 17 ? "afternoons" : "evenings";
  const parts = [...new Set(slots.map((s) => dayPart(s.hour)))];
  const subject = slots.length === 1 && slots[0] ? `${DAY_NAMES[slots[0].dow]} ${hourLabel(slots[0].hour, slots[0].minute)} ${slots[0].title}`
    : days.length === 1 && days[0] != null ? `${DAY_NAMES[days[0]]}s`
      : /^(weekday|weekend|weeknight)/i.test(p.name) ? p.name
        : `${days.map((d) => SHORT_DAY[d]).join(", ").replace(/, ([^,]*)$/, " and $1")} ${parts.length === 1 ? parts[0] : slots.every((x) => x.hour < 17) ? "daytime classes" : "classes"}`;
  const plural = slots.length !== 1;
  const headline = fill == null ? `${subject}: no history yet`
    : busy ? `${subject} ${plural ? "are" : "is"} in demand, capture more value`
      : `${subject} ${plural ? "have" : "has"} empty seats, sell more of them`;

  const refine = `Help me adjust the suggested rule set "${p.name}". It covers ${labels.join(", ")}. ${p.observation} ` +
    `It proposes up to ${r.maxSeats} seats, a ${money(r.floorPoints)} floor, on sale ${r.releaseWindowHours}h before, and stopping at ${Math.round(r.releaseBelowPct * 100)}% full.`;
  // Just the headline until opened (2026-12-13 review: "headline then you click into all the data").
  return (
    <div className={`flex flex-col rounded-[20px] ${suggestedBox}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 px-5 py-4 text-left">
        <p className="min-w-0 flex-1 t-body font-medium text-ink">{headline}</p>
        <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted transition-transform duration-200 ${open ? "rotate-90" : ""}`}><IconChevron size={16} /></span>
      </button>
      {open && <div className="mo-fade-in flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">

      <FillChart week={week} group={inGroup} rest={rest} />

      <div className="grid gap-2 @md:grid-cols-3">
        {r.maxSeats !== std.maxSeats && (
          <ChangeTile label="Seats per class">
            <span className="flex flex-wrap items-center gap-1" aria-label={`${std.maxSeats} seats now, ${r.maxSeats} suggested`}>
              {Array.from({ length: Math.max(r.maxSeats, std.maxSeats) }, (_, i) => (
                <span key={i} aria-hidden className={`h-3 w-3 rounded-full ${i < Math.min(r.maxSeats, std.maxSeats) ? "bg-blue-700" : i < r.maxSeats ? "bg-blue-400" : "border-[1.5px] border-[#c4c9ce]"}`} />
              ))}
              <span className="ms-1.5 tabular-nums"><span className="text-muted">{std.maxSeats} →</span> {r.maxSeats}</span>
            </span>
          </ChangeTile>
        )}
        {r.floorPoints !== std.floorPoints && (
          <ChangeTile label="Lowest price"><span className="tabular-nums"><span className="text-muted">{money(std.floorPoints)} →</span> {money(r.floorPoints)}</span></ChangeTile>
        )}
        {r.releaseWindowHours !== std.releaseWindowHours && (
          <ChangeTile label="On sale before class"><span className="tabular-nums"><span className="text-muted">{std.releaseWindowHours}h →</span> {r.releaseWindowHours}h</span></ChangeTile>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={onApply} disabled={!canAdd} title={canAdd ? undefined : `Up to ${MAX_SETS} rule sets`}>Add as rule set</Button>
        <AskConcierge label="Refine with concierge" prompt={refine} about={{ title: p.name, sub: "Suggested rule set" }} />
        <Button variant="ghost" onClick={onDismiss}>Dismiss</Button>
      </div>
      </div>}
    </div>
  );
}

/** One before-and-after rule change: a quiet label over the old value (grey) and the new one (ink). */
function ChangeTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl bg-surface px-4 py-3">
      <span className="t-label text-muted">{label}</span>
      <span className="t-body font-medium text-ink">{children}</span>
    </div>
  );
}

/**
 * How full each weekly class usually runs, in week order. This group's classes are blue with their number on top;
 * the rest of the week is grey, with a dashed line at its average.
 */
function FillChart({ week, group, rest }: { week: WeeklySlot[]; group: Set<string>; rest: number | null }) {
  const H = 112;
  return (
    <div className="rounded-xl bg-surface px-4 pb-3 pt-4" role="img"
      aria-label={`Usual fill by class. ${week.filter((s) => group.has(s.key)).map((s) => `${DAY_NAMES[s.dow]} ${hourLabel(s.hour, s.minute)} ${s.title} ${s.avgFillPct ?? "no history"}%`).join(", ")}. Rest of week ${rest ?? "?"}%.`}>
      <div className="relative flex items-end gap-1.5" style={{ height: H + 18 }}>
        {rest != null && (
          <div className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-[#8a9097]" style={{ bottom: (rest / 100) * H }}>
            <span className="absolute -top-5 right-0 bg-surface ps-1.5 t-label tabular-nums text-muted">Rest of week {rest}%</span>
          </div>
        )}
        {week.map((s) => {
          const hit = group.has(s.key), pct = s.avgFillPct ?? 0;
          return (
            <div key={s.key} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${DAY_NAMES[s.dow]} ${hourLabel(s.hour, s.minute)} · ${s.title} · usually ${s.avgFillPct ?? "?"}% full`}>
              {hit && <span className="t-label font-medium tabular-nums text-blue-700">{s.avgFillPct ?? "new"}{s.avgFillPct != null && "%"}</span>}
              <span className={`w-full max-w-9 rounded-t-md ${hit ? "bg-blue-600" : "bg-[#dfe3e7]"}`} style={{ height: Math.max(3, (pct / 100) * H) }} />
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5 border-t border-hairline pt-1.5">
        {week.map((s, i) => {
          const hit = group.has(s.key), newDay = i === 0 || week[i - 1]?.dow !== s.dow;
          return (
            <span key={s.key} className={`flex min-w-0 flex-1 flex-col items-center text-[11px] leading-[14px] tabular-nums ${hit ? "font-medium text-ink" : "text-muted"}`}>
              <span className={newDay ? "" : "invisible"}>{SHORT_DAY[s.dow]}</span>
              <span>{hourLabel(s.hour, s.minute).replace(/:00/, "").replace(/m$/, "")}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ---- Your week: off-peak days and the classes on Open Seats -------------------------------


function blocked(rules: Rules, s: WeeklySlot) {
  return rules.neverRelease.some((b) => !b.holiday && b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour);
}

function WeekCard({ week, draft, onChange, spot, onOpenSet, pointValueUsd }: {
  week: WeeklySlot[]; draft: Draft; onChange: (d: Draft) => void; spot: string | null; onOpenSet: (id: string) => void; pointValueUsd: number;
}) {
  const picked = new Set(draft.slots);
  const days = WEEK.map((dow) => ({ dow, list: week.filter((s) => s.dow === dow) }));
  const isOn = (s: WeeklySlot) => picked.has(s.key) && !blocked(draft.rules, s);

  // Picking a class inside a never-release time takes that time off the never-release list.
  function pick(keys: string[]) {
    const add = week.filter((s) => keys.includes(s.key));
    const neverRelease = draft.rules.neverRelease.filter((b) => b.holiday || !add.some((s) => b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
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
  useOnScreen(openSel ? { title: `${SHORT_DAY[openSel.dow]} ${hourLabel(openSel.hour, openSel.minute)} ${openSel.title}`, sub: "Class on your week" } : null);
  const choose = (key: string) => { const next = selKey === key ? null : key; setSelKey(next); if (next) setShownKey(next); };
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setSelKey(null); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);

  return (
    <div className="flex items-stretch">
      <div className={`${card} @container min-w-0 flex-1 p-5 sm:p-6`}>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <CardTitle>Your week</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant={editing ? "primary" : "secondary"} aria-pressed={editing}
              onClick={() => { setEditing(!editing); setSelKey(null); }}>{editing ? "Done" : "Edit classes"}</Button>
          </div>
        </div>

        {/* Seven open columns split by hairlines, no grey panels (2026-12-13 review: "make it prettier"). */}
        <div className="grid grid-cols-2 gap-y-4 @md:grid-cols-4 @lg:grid-cols-7 @lg:divide-x @lg:divide-hairline">
          {days.map((d) => (
            <div key={d.dow} className="flex min-w-0 flex-col gap-2 px-1.5">
              <p className="px-1 pb-1 t-label font-medium uppercase tracking-[0.06em] text-muted">{SHORT_DAY[d.dow]}</p>
              {d.list.length === 0
                ? <p className="px-1 t-label text-subtle">No classes</p>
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
            { label: "On Open Seats", color: "#e6f4ff" },
            { label: "Off-peak, room to fill", color: "#ffffff", border: "#99d5ff" },
            { label: "Not on Open Seats", color: "#ffffff", border: "#e1e4e6" },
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
                  <span aria-hidden className={`grid h-5 w-5 place-items-center rounded-full text-[12px] ${x.on ? "bg-primary text-on-primary" : "bg-secondary text-muted"}`}>{x.on ? "✓" : "–"}</span>
                  {x.on ? "Added" : "Took off"} {SHORT_DAY[s.dow]} {hourLabel(s.hour, s.minute)} {s.title} {x.on ? "to" : "from"} Open Seats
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
        <div className={`fixed inset-y-0 right-0 z-50 w-full max-w-[420px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none lg:absolute lg:inset-y-0 lg:left-0 lg:z-auto lg:ml-4 lg:w-[380px] lg:max-w-none lg:transition-[opacity,transform] lg:duration-500 ${open ? "translate-x-0 lg:opacity-100" : "translate-x-full lg:translate-x-6 lg:opacity-0"}`}>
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
  // On = soft blue fill. Off-peak = white with a blue outline, the room to fill. Everything else = a quiet outline.
  // No colored left edge (2026-12-13 review: "get rid of the darkened colors on the left sides").
  const look = on
    ? "bg-blue-100 hover:bg-blue-200"
    : s.offPeak
        ? "bg-surface ring-1 ring-inset ring-blue-300 hover:bg-blue-50"
        : "bg-surface ring-1 ring-inset ring-hairline hover:bg-[#f7f8f9]";
  const timeColor = on ? "text-blue-800" : s.offPeak ? "text-blue-600" : "text-muted";
  return (
    <button type="button" onClick={onClick} {...(editing ? { role: "checkbox", "aria-checked": on } : { "aria-expanded": picked })}
      aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour, s.minute)}${on ? ", on Open Seats" : s.offPeak ? ", off-peak" : ""}`}
      className={`flex h-[4.25rem] min-w-0 flex-col justify-start gap-0.5 overflow-hidden rounded-lg px-2.5 py-2 text-left transition-[opacity,transform,colors] duration-200 ${look} ${dim ? "opacity-30" : ""} ${lit ? "-translate-y-0.5" : ""} ${picked || lit ? "outline-2 outline-offset-2 outline-[#202223]" : ""}`}>
      <span className={`flex h-4 items-center gap-1 t-label tabular-nums ${timeColor}`}>
        {hourLabel(s.hour, s.minute)}
        {editing
          ? <span aria-hidden className={`ms-auto grid h-4 w-4 place-items-center rounded-[5px] text-[12px] ${on ? "bg-ink text-on-primary" : "border-[1.5px] border-current opacity-50"}`}>{on ? "✓" : ""}</span>
          : on && setColor && <span aria-hidden className="ms-auto h-2 w-2 rounded-full" style={{ background: setColor }} />}
      </span>
      <span lang="en" className="line-clamp-2 text-[12px] font-semibold leading-[1.25] text-ink hyphens-auto @3xl:t-small @3xl:font-semibold">{s.title}</span>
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

  // The one reason: how many seats sit empty on a typical week, and what that means for Open Seats.
  const cap = s.next?.capacity ?? 10;
  const empty = s.avgFillPct == null ? cap : Math.max(0, Math.round(cap * (1 - s.avgFillPct / 100)));
  const emptyUsd = Math.round(empty * s.cashPrice);
  const worthIt = s.avgFillPct == null || s.avgFillPct < 70 || (s.offPeak && empty >= 2);
  const pitch = s.avgFillPct == null
    ? { verdict: on ? "Keep it on" : "Put it on Open Seats", reason: "New class: Open Seats fills seats while people find it." }
    : worthIt
      ? { verdict: on ? "Keep it on" : "Put it on Open Seats", reason: `${empty} of ${cap} seats sit empty on a typical ${DAY_NAMES[s.dow]}: up to ${usd(emptyUsd)} a week you're not earning.` }
      : { verdict: on ? "Consider taking it off" : "Leave it off", reason: `It's ${s.avgFillPct}% full without discounts, so Open Seats would mostly sell seats you'd sell at ${usd(s.cashPrice)} anyway.` };

  const reasons: string[] = [];
  if (s.avgFillPct != null && weekAvg != null) reasons.push(`Usually ${s.avgFillPct}% full, against ${weekAvg}% across your week.`);
  if (rank != null) reasons.push(`Your ${ord(rank)} class of ${known.length}.`);
  if (s.offPeak) reasons.push(/^usually|^new/i.test(s.why) ? "Off-peak: a quieter time, when fewer people look for classes." : `Off-peak (${s.why.toLowerCase()}): fewer people look for classes then.`);
  if (s.bestBet) reasons.push("Off-peak and under 40% full: the classes Open Seats fills best.");
  if (!s.offPeak && (s.avgFillPct ?? 0) >= 70) reasons.push("Discounting seats here would mostly give away seats you'd sell anyway.");
  if (s.avgFillPct == null) reasons.push("New class: no fill history yet.");

  const ruleRows = [
    // The engine never sells a seat above the class's own price: a floor higher than it means no discount here.
    { l: "Lowest price", v: usd(Math.round(Math.min(rules.floorPoints * pointValueUsd, s.cashPrice))) },
    { l: "On sale", v: `${rules.releaseWindowHours}h before` },
    { l: "Stops at", v: `${Math.round(rules.releaseBelowPct * 100)}% full` },
    { l: "Seats", v: `Up to ${rules.maxSeats}` },
  ];

  return (
    <aside aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour, s.minute)}`}
      className="relative flex h-full flex-col gap-6 overflow-y-auto rounded-l-[24px] bg-[#f3f4f5] p-6 shadow-[0_16px_48px_rgba(0,0,0,0.14)] lg:rounded-[24px] lg:shadow-none">
      <button onClick={onClose} aria-label="Close class details"
        className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-surface text-ink transition-transform duration-300 ease-[cubic-bezier(0.175,0.885,0.32,1.275)] hover:scale-110">
        <IconClose size={16} />
      </button>

      <div className="flex flex-col gap-3 pe-10">
        <p className="flex items-center gap-1.5 t-small tabular-nums text-muted">
          {DAY_NAMES[s.dow]} {hourLabel(s.hour, s.minute)}
          {s.offPeak && <><span aria-hidden>·</span><span className="text-blue">Off-peak</span></>}
        </p>
        <h2 className="-mt-2 flex items-center gap-1 t-h2 text-ink">
          {s.title}
          <AskConcierge variant="icon" about={{ title: `${SHORT_DAY[s.dow]} ${hourLabel(s.hour, s.minute)} ${s.title}`, sub: "Class on your week" }} prompt={`Should ${s.title} on ${DAY_NAMES[s.dow]} ${hourLabel(s.hour, s.minute)} be on Open Seats? ${reasons.join(" ")}${on ? ` It's on, following ${setName}.` : ""}`} />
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
        <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full transition-colors" style={{ background: on ? "#2f6aa3" : SOFT }}>
          <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${on ? "translate-x-4" : ""}`} />
        </span>
      </button>

      {/* One reason, shown, instead of fill history, next class and price (2026-12-13 review: "just have one
          compelling reason to have this on open seats or not"). */}
      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <p className="t-label font-medium text-blue-700">{pitch.verdict}</p>
        <h3 className="t-h3 text-ink [text-wrap:pretty]">{pitch.reason}</h3>
        {s.avgFillPct != null && (
          <div className="flex flex-col gap-2 rounded-[20px] bg-surface p-4">
            <div className="flex flex-wrap gap-1.5" role="img" aria-label={`A typical ${DAY_NAMES[s.dow]}: ${cap - empty} of ${cap} seats taken`}>
              {Array.from({ length: cap }, (_, i) => (
                <span key={i} className={`h-5 w-5 rounded-[5px] ${i < cap - empty ? "bg-[#d0d3d6]" : "border-[1.5px] border-blue-500 bg-blue-100"}`} />
              ))}
            </div>
            <span className="flex gap-4 t-label text-muted">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[#d0d3d6]" />Booked on a typical week</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-blue-500 bg-blue-100" />Empty</span>
            </span>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 border-t border-hairline pt-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="flex items-center gap-2 t-h3 text-ink">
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
    const neverRelease = draft.rules.neverRelease.filter((b) => b.holiday || !(b.dow === s.dow && s.hour >= b.startHour && s.hour < b.endHour));
    onChange({
      ...draft, rules: { ...draft.rules, neverRelease }, slots: [...new Set([...draft.slots, s.key])],
      assign: { ...draft.assign, [s.key]: { set: setId, overrides: {} } },
    });
  }

  return (
    <div className="-mt-1 mb-6 rounded-2xl border border-hairline p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="t-body font-medium text-ink">Classes <span className="tabular-nums font-normal text-muted">{count} of {week.length}</span></p>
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
              <p className="flex h-7 items-center px-2 t-small font-medium text-ink">{SHORT_DAY[dow]}</p>
              {list.length === 0 && <p className="flex h-[4.75rem] items-center justify-center rounded-xl border border-dashed border-hairline t-label text-muted">No classes</p>}
              {list.map((s) => {
                const on = inSet(s);
                const from = setOfSlot(draft, s.key), color = colorOf(draft, from);
                const status = on ? null : !isOn(s) ? "Not on Open Seats" : `In ${setNameIn(draft, from)}`;
                return (
                  <button key={s.key} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(s)} title={status ?? undefined}
                    aria-label={`${s.title}, ${DAY_NAMES[s.dow]} ${hourLabel(s.hour, s.minute)}${status ? `, ${status}` : ""}`}
                    className={`flex h-[4.75rem] min-w-0 flex-col gap-1 rounded-xl border px-2 py-2 text-left transition-colors @3xl:px-2.5 ${on ? "border-[#000a14] bg-[#000a14] text-on-primary" : isOn(s) ? "border-hairline bg-surface text-ink hover:bg-secondary" : "border-dashed border-hairline bg-surface text-ink hover:bg-secondary"}`}>
                    <span className={`flex h-4 items-center gap-1 t-label tabular-nums ${on ? "text-blue-200" : "text-muted"}`}>
                      {hourLabel(s.hour, s.minute)}
                      {!on && isOn(s) && <span aria-hidden className="h-2 w-2 rounded-full" style={color ? { background: color } : { border: `1.5px solid ${SOFT}` }} />}
                      <span aria-hidden className={`ms-auto grid h-4 w-4 place-items-center rounded-[5px] text-[12px] ${on ? "bg-on-primary text-ink" : "border-[1.5px] border-current opacity-50"}`}>{on ? "✓" : ""}</span>
                    </span>
                    <span lang="en" className={`line-clamp-2 text-[12px] font-semibold leading-[1.25] hyphens-auto @3xl:t-small @3xl:font-semibold ${on ? "text-on-primary" : "text-ink"}`}>{s.title}</span>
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
    // Label on the left, control on the right, and any suggestion squeezed between them (2026-12-13 review).
    <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 py-5 first:pt-0 @3xl:flex-nowrap ${last ? "pb-0" : "border-b border-hairline"}`}>
      <div className="min-w-[180px] flex-1 @3xl:w-auto @3xl:max-w-[320px] @3xl:flex-none">
        <p className="flex items-center gap-0.5 t-body font-medium text-ink">{label}{ask && <AskConcierge prompt={ask} variant="icon" />}</p>
        <p className="t-small text-muted @3xl:whitespace-nowrap">{hint}</p>
        {changed && (
          <p className="mo-fade-in mt-1.5 flex flex-wrap items-center gap-x-2 t-small text-muted">
            <span>Was <span className="tabular-nums">{changed.was}</span></span>
            <button type="button" onClick={changed.undo} className="text-ink underline underline-offset-2 hover:text-positive">Undo</button>
          </p>
        )}
      </div>
      {suggestion && <div className="order-last basis-full @3xl:order-none @3xl:min-w-0 @3xl:flex-1 @3xl:basis-auto">{suggestion}</div>}
      <div key={changed ? `was-${changed.was}` : "same"} className={`ms-auto shrink-0 ${changed ? "mo-changed rounded-full" : ""}`}>{children}</div>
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

/** A suggestion drawn from the studio's own data, one tap to use, in one compact row. Callers leave it out once it is in use. */
function Suggest({ s, format, onApply }: { s: Suggestion; format: (v: number) => string; onApply: (v: number) => void }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl py-2 pe-2 ps-3 ${suggestedBox}`}>
      <p className="min-w-0 flex-1 line-clamp-2 t-small text-muted [text-wrap:pretty]" title={s.why}>{s.why}</p>
      <Button variant="secondary" className="shrink-0" onClick={() => onApply(s.value)}>Use {format(s.value)}</Button>
    </div>
  );
}

function StepBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return <button aria-label={label} onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full bg-secondary t-h3 text-ink hover:bg-secondary-hover">{children}</button>;
}
