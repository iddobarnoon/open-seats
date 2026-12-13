"use client";

import { Children, isValidElement, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Badge, Button, Simulated } from "@/components/ui";
import { IconClose } from "@/components/icons";
import { DAY_NAMES, hourLabel, usd } from "@/lib/time";
import { card, DATA_CHANGED, dataChanged, Segmented } from "./kit";
import type { SuggestionAction } from "@/lib/neighborhood";
import type { ScheduleChange } from "@/lib/schedule";
import type { Audience, ClassPack } from "@/lib/packs";

// Create, move or pause a weekly class, or make a class pack. Opened from a suggestion (prefilled from its
// action) or from the Suggestions header. Every save writes to the studio's schedule and shows under
// "In your plan" with Undo.

export type WeeklyClass = {
  key: string; title: string; dow: number; hour: number; minute: number; cashPrice: number; avgFillPct: number | null; dates: number; booked: number; capacity: number;
  instructor: string | null; description: string | null; durationMinutes: number | null; nextDates: string[];
};
export type ScheduleData = {
  classes: WeeklyClass[]; avgPrice: number; avgCapacity: number; defaultDuration: number; bookingTool: string; changes: ScheduleChange[]; packs: ClassPack[];
  audiences: Record<Audience, string>; audienceSizes: Record<Audience, number>;
};
export type EditorMode = "add" | "move" | "pause" | "pack";
export type EditorOpen = { mode: EditorMode; action?: SuggestionAction; suggestionId?: string; title?: string; only?: boolean };

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const HOURS = Array.from({ length: 17 }, (_, i) => 6 + i);
// Filled, borderless inputs on a soft grey: the field reads as a place to type, not a box to inspect.
const control = "w-full bg-[#f2f4f5] px-4 text-[15px] text-ink outline-none placeholder:text-[#9a9ea2] transition-[background-color,box-shadow] duration-150 hover:bg-[#eceef0] focus:bg-surface focus:shadow-[0_0_0_1.5px_#000a14] aria-[invalid=true]:shadow-[0_0_0_1.5px_#1f4f80]";
const field = `h-11 rounded-full ${control}`;
const when = (dow: number, hour: number, minute = 0) => `${DAY_NAMES[dow].slice(0, 3)} ${hourLabel(hour, minute)}`;
const LENGTHS = [30, 45, 60, 75, 90, 120, 150, 180, 240];
const minutesLabel = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hr${m > 60 ? "s" : ""}`);
/** "12:30pm" for a class starting at `hour` that runs `minutes`. */
export const endsAt = (hour: number, minutes: number) => {
  const t = hour * 60 + minutes, h = Math.floor(t / 60) % 24, m = t % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};

export function useScheduleData(studioId: string) {
  const [d, setD] = useState<ScheduleData | null>(null);
  const load = useCallback(() => {
    fetch(`/api/partner/${studioId}/schedule`).then((r) => r.json()).then((x) => { if (!x.error) setD(x); });
  }, [studioId]);
  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED, load);
    return () => window.removeEventListener(DATA_CHANGED, load);
  }, [load]);
  return d;
}

async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong");
  return j;
}

/** A label over its control. Optional fields say so; required ones show an error once the owner tries to save. */
function Field({ label, children, hint, optional, error, wide }: { label: string; children: ReactNode; hint?: ReactNode; optional?: boolean; error?: string | null; wide?: boolean }) {
  return (
    <label className={`flex min-w-0 flex-col gap-2 ${wide ? "col-span-2" : ""}`}>
      <span className="flex items-baseline gap-1.5 text-[12px] font-medium text-ink">
        {label}{optional && <span className="font-normal text-muted">Optional</span>}
      </span>
      {children}
      {error ? <span className="text-[12px] text-[#1f4f80]">{error}</span> : hint && <span className="text-[12px] leading-[1.4] text-muted">{hint}</span>}
    </label>
  );
}

/** A group of fields under a small heading, two columns. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="text-[15px] font-medium tracking-[-0.1px] text-ink">{title}</h3>
      <div className="grid grid-cols-2 gap-x-4 gap-y-5">{children}</div>
    </section>
  );
}

const Chevron = ({ up }: { up?: boolean }) => (
  <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className={`shrink-0 text-muted transition-transform duration-150 ${up ? "rotate-180" : ""}`}><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Check = () => (
  <svg aria-hidden width="14" height="14" viewBox="0 0 14 14" className="shrink-0"><path d="M3 7.5 5.8 10 11 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

type Opt = { value: string; label: ReactNode; sub?: ReactNode; group?: string };

/**
 * A dropdown in the app's own style instead of the browser's menu: the trigger looks like the inputs, and the list
 * is a white card that opens under it (or above, near the bottom of the screen). Fixed-positioned, so the dialog's
 * scrolling body never clips it. Arrow keys, Enter and Esc work; Esc closes the list, not the dialog.
 */
function Dropdown({ value, options, onChange, invalid, renderValue, label }: {
  value: string; options: Opt[]; onChange: (v: string) => void; invalid?: boolean; renderValue?: (o: Opt | undefined) => ReactNode; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 16, above = r.top - 16;
    const up = below < 240 && above > below;
    setPos({ left: r.left, width: r.width, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), maxHeight: Math.min(320, up ? above : below) });
  }, []);
  const show = () => { place(); setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!list.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", away);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("mousedown", away); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const choose = (v: string) => { onChange(v); setOpen(false); trigger.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { show(); return; }
      setActive((i) => Math.min(options.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1))));
    }
    if ((e.key === "Enter" || e.key === " ") && open) { e.preventDefault(); const o = options[active]; if (o) choose(o.value); }
  };

  return (
    <span className="relative block" onKeyDown={onKey}>
      <button ref={trigger} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setOpen(false) : show())}
        className={`${field} flex items-center justify-between gap-3 text-left ${open ? "bg-surface shadow-[0_0_0_1.5px_#000a14]" : invalid ? "shadow-[0_0_0_1.5px_#1f4f80]" : ""}`}>
        <span className="min-w-0 flex-1 truncate">{renderValue ? renderValue(current) : current?.label}</span>
        <Chevron up={open} />
      </button>
      {/* Portaled to <body>: the dialog animates with a transform, which would make `fixed` relative to it. */}
      {open && pos && createPortal(
        <div ref={list} role="listbox" aria-label={label}
          className="os-pop fixed z-[90] overflow-y-auto rounded-[20px] border border-hairline bg-surface p-1.5 shadow-[0_12px_40px_rgba(0,10,20,0.16)]"
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}>
          {options.map((o, i) => {
            const head = o.group && o.group !== options[i - 1]?.group ? o.group : null;
            const on = o.value === value;
            return (
              <div key={o.value}>
                {head && <div className={`px-3 pb-1 text-[12px] font-medium text-muted ${i ? "pt-3" : "pt-1.5"}`}>{head}</div>}
                <button type="button" role="option" aria-selected={on} data-i={i} onMouseEnter={() => setActive(i)} onClick={() => choose(o.value)}
                  className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left text-[15px] text-ink ${i === active ? "bg-[#f2f4f5]" : ""}`}>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.sub && <span className="shrink-0 text-[12px] text-muted">{o.sub}</span>}
                  <span className={`w-[14px] ${on ? "text-ink" : "text-transparent"}`}><Check /></span>
                </button>
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </span>
  );
}

/** Same call shape as a native <select> with <option> children, drawn as the app's own dropdown. */
function Select({ value, onChange, children, invalid }: { value: string | number; onChange: (v: string) => void; children: ReactNode; invalid?: boolean }) {
  const options: Opt[] = [];
  Children.forEach(children, (c) => {
    if (isValidElement<{ value: string | number; children: ReactNode }>(c)) options.push({ value: String(c.props.value), label: c.props.children });
  });
  return <Dropdown value={String(value)} options={options} onChange={onChange} invalid={invalid} />;
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });

/** Pick one of the studio's weekly classes: the name, with its day and time as a quiet second detail, grouped by day. */
function ClassPicker({ classes, value, onChange }: { classes: WeeklyClass[]; value: string; onChange: (k: string) => void }) {
  const options: Opt[] = [...classes]
    .sort((a, b) => ((a.dow + 6) % 7) - ((b.dow + 6) % 7) || a.hour - b.hour)
    .map((c) => ({ value: c.key, label: c.title, sub: hourLabel(c.hour, c.minute), group: DAY_NAMES[c.dow] }));
  return (
    <Dropdown label="Class" value={value} options={options} onChange={onChange}
      renderValue={(o) => {
        const c = classes.find((x) => x.key === o?.value);
        return c ? <span>{c.title}<span className="text-muted"> · {DAY_NAMES[c.dow].slice(0, 3)} {hourLabel(c.hour, c.minute)}</span></span> : "Pick a class";
      }} />
  );
}

/** Everything about the class as it runs now, so the owner can compare before moving or pausing it. */
function NowCard({ c }: { c: WeeklyClass }) {
  const fill = c.avgFillPct;
  const rows: { label: string; value: ReactNode }[] = [
    { label: "Instructor", value: c.instructor ?? <span className="text-muted">Not set</span> },
    { label: "Price", value: usd(c.cashPrice) },
    { label: "Usually", value: fill == null ? <span className="text-muted">New, no history yet</span> : (
      <span className="flex items-center gap-2.5">
        <span className="tabular-nums">{fill}% full</span>
        <span className="h-1.5 w-16 rounded-full bg-[#e3e6e8]"><span className="block h-1.5 rounded-full bg-primary" style={{ width: `${fill}%` }} /></span>
      </span>
    ) },
    { label: "Booked", value: c.booked ? `${c.booked} guest${c.booked === 1 ? "" : "s"} across ${c.dates} date${c.dates === 1 ? "" : "s"}` : "Nobody yet" },
    { label: "Next dates", value: c.nextDates.slice(0, 3).map(fmtDate).join(", ") + (c.nextDates.length > 3 ? ` +${c.nextDates.length - 3}` : "") },
  ];
  return (
    <div className="col-span-2 overflow-hidden rounded-[20px] bg-[#f6f7f8]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-[#e7e9eb] px-5 py-4">
        <span className="text-[16px] font-medium text-ink">{c.title}</span>
        <span className="text-[14px] text-ink">
          {DAY_NAMES[c.dow]}s, {hourLabel(c.hour, c.minute)}{c.durationMinutes ? `–${endsAt(c.hour, c.durationMinutes)}` : ""}
          <span className="text-muted"> · {c.capacity} seats</span>
        </span>
      </div>
      <dl className="grid grid-cols-[108px_1fr] gap-x-4 gap-y-2.5 px-5 py-4 text-[14px]">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-muted">{r.label}</dt>
            <dd className="min-w-0 text-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A number with a unit inside the field ($, seats, days). */
function NumberInput({ value, onChange, min, max, step = 1, prefix, suffix, invalid }: {
  value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; prefix?: string; suffix?: string; invalid?: boolean;
}) {
  return (
    <span className="relative block">
      {prefix && <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-muted">{prefix}</span>}
      <input type="number" inputMode="numeric" aria-invalid={invalid || undefined} min={min} max={max} step={step} value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
        className={`${field} tabular-nums ${prefix ? "pl-8" : ""} ${suffix ? "pr-16" : ""}`} />
      {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[14px] text-muted">{suffix}</span>}
    </span>
  );
}

const DAY_OPTIONS = WEEK.map((d) => <option key={d} value={d}>{DAY_NAMES[d]}</option>);
const HOUR_OPTIONS = HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>);

/** The editor, as a centered dialog: a fixed header and footer around a scrolling form. Esc or the backdrop closes it. */
export function ScheduleEditor({ studioId, data, open, onClose }: { studioId: string; data: ScheduleData; open: EditorOpen; onClose: () => void }) {
  const [mode, setMode] = useState<EditorMode>(open.mode);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const a = open.action;
  const first = data.classes[0];

  // Add
  const [title, setTitle] = useState(a?.kind === "add" ? a.title : "");
  const [dow, setDow] = useState(a && "dow" in a ? a.dow : 1);
  const [hour, setHour] = useState(a && "hour" in a ? a.hour : 18);
  const [capacity, setCapacity] = useState(a?.kind === "add" ? a.capacity : data.avgCapacity);
  const [price, setPrice] = useState(a?.kind === "add" ? a.cashPrice : data.avgPrice);
  const [weeks, setWeeks] = useState(a && "weeks" in a ? a.weeks : 4);
  const [duration, setDuration] = useState(data.defaultDuration);
  const [description, setDescription] = useState("");
  const [instructor, setInstructor] = useState("");
  // Move / pause
  const [slotKey, setSlotKey] = useState(a && "slotKey" in a ? a.slotKey : first?.key ?? "");
  const picked = data.classes.find((c) => c.key === slotKey);
  // Moving a class often means a new name and a different teacher at the new time.
  const [moveTitle, setMoveTitle] = useState(picked?.title ?? "");
  const [moveInstructor, setMoveInstructor] = useState(picked?.instructor ?? "");
  const pickClass = (k: string) => {
    setSlotKey(k);
    const c = data.classes.find((x) => x.key === k);
    setMoveTitle(c?.title ?? ""); setMoveInstructor(c?.instructor ?? "");
  };
  // Pack
  const [name, setName] = useState(a?.kind === "pack" ? a.name : "4-class pack");
  const [count, setCount] = useState(a?.kind === "pack" ? a.classCount : 4);
  const [packPrice, setPackPrice] = useState(a?.kind === "pack" ? a.priceUsd : Math.round(data.avgPrice * 4 * 0.85));
  const [validDays, setValidDays] = useState(a?.kind === "pack" ? a.validDays : 60);
  const [audience, setAudience] = useState<Audience>(a?.kind === "pack" ? a.audience : "occasional");
  const [anyClass, setAnyClass] = useState(true);
  const [covers, setCovers] = useState<string[]>([]);
  const quote = usePackQuote(studioId, mode === "pack" && Number.isFinite(count) && Number.isFinite(packPrice) ? { classCount: count, priceUsd: packPrice, slotKeys: anyClass ? null : covers, audience } : null);

  // What's missing, per field. Errors show only after the first save attempt; the footer always says what's left.
  const missing: Record<string, string | null> = mode === "add" ? {
    title: title.trim() ? null : "Give the class a name",
    capacity: Number.isInteger(capacity) && capacity >= 1 ? null : "How many seats?",
    price: Number.isFinite(price) && price >= 5 ? null : "At least $5",
  } : mode === "move" ? {
    moveTitle: moveTitle.trim() ? null : "Give the class a name",
    same: picked && picked.dow === dow && picked.hour === hour && moveTitle.trim() === picked.title ? "Pick a new day or time" : null,
  } : mode === "pack" ? {
    name: name.trim() ? null : "Give the pack a name",
    count: Number.isInteger(count) && count >= 2 ? null : "At least 2 classes",
    packPrice: Number.isFinite(packPrice) && packPrice >= 10 ? null : "At least $10",
    covers: anyClass || covers.length ? null : "Pick at least one class",
  } : {};
  const firstMissing = Object.values(missing).find(Boolean) ?? null;
  const show = (k: string) => (tried ? missing[k] ?? null : null);

  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>(".overflow-y-auto input, .overflow-y-auto textarea, .overflow-y-auto button[aria-haspopup]")?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose, mode]);

  async function save() {
    setTried(true);
    if (firstMissing) return;
    setBusy(true); setErr(null);
    const sid = open.suggestionId;
    try {
      if (mode === "pack") {
        await send(`/api/partner/${studioId}/packs`, "POST", { name, classCount: count, priceUsd: packPrice, validDays, audience, slotKeys: anyClass ? null : covers, suggestionId: sid });
      } else {
        const body = mode === "add" ? { action: "add", title, dow, hour, capacity, cashPrice: price, weeks, durationMinutes: duration, description, instructor }
          : mode === "move" ? { action: "move", slotKey, dow, hour, title: moveTitle, instructor: moveInstructor }
          : { action: "pause", slotKey, weeks };
        await send(`/api/partner/${studioId}/schedule`, "POST", { ...body, suggestionId: sid });
      }
      dataChanged();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const heading = { add: "New class", move: "Move a class", pause: "Pause a class", pack: open.only ? "New bundle" : "New class pack" }[mode];
  const cta = { add: `Add ${weeks} week${weeks === 1 ? "" : "s"}`, move: "Move class", pause: `Pause ${weeks} week${weeks === 1 ? "" : "s"}`, pack: "Start selling" }[mode];
  const noClasses = (mode === "move" || mode === "pause") && !data.classes.length;

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center p-4">
      <button aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[rgba(0,10,20,0.24)]" />
      <div ref={dialog} role="dialog" aria-modal aria-label={heading} className={`os-pop relative flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden ${card} shadow-[0_16px_48px_rgba(0,10,20,0.18)]`}>
        <header className="flex flex-col gap-5 px-8 pb-6 pt-7">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="t-h2 text-ink">{heading}</h2>
              {open.title && <p className="t-small text-muted">From the suggestion: {open.title}</p>}
            </div>
            <button onClick={onClose} aria-label="Close" className="-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-secondary hover:text-ink"><IconClose size={16} /></button>
          </div>
          {!open.suggestionId && !open.only && (
            <Segmented label="What to do" value={mode} onChange={(m) => { setMode(m); setErr(null); setTried(false); }} options={[
              { value: "add", label: "Add" }, { value: "move", label: "Move" }, { value: "pause", label: "Pause" }, { value: "pack", label: "Class pack" },
            ]} />
          )}
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto px-8 pb-8">
          {mode === "add" && (
            <>
              <Section title="About the class">
                <Field wide label="Class name" error={show("title")}>
                  <input aria-invalid={!!show("title") || undefined} className={field} value={title} maxLength={60} placeholder="e.g. Sunday Family Clay" onChange={(e) => setTitle(e.target.value)} />
                </Field>
                <Field wide label="Instructor" optional>
                  <input className={field} value={instructor} maxLength={60} placeholder="Who teaches it" onChange={(e) => setInstructor(e.target.value)} />
                </Field>
                <Field wide label="Description" optional hint="Shown to members on Bilt and in your listings.">
                  <textarea className={`${control} min-h-[104px] resize-none rounded-[20px] py-3 leading-[1.45]`} rows={3} maxLength={500} value={description}
                    placeholder="What people make or do, who it's for, what to bring" onChange={(e) => setDescription(e.target.value)} />
                </Field>
              </Section>
              <Section title="When">
                <Field label="Day"><Select value={dow} onChange={(v) => setDow(Number(v))}>{DAY_OPTIONS}</Select></Field>
                <Field label="Starts"><Select value={hour} onChange={(v) => setHour(Number(v))}>{HOUR_OPTIONS}</Select></Field>
                <Field label="Length" hint={`Ends at ${endsAt(hour, duration)}`}>
                  <Select value={duration} onChange={(v) => setDuration(Number(v))}>
                    {[...new Set([...LENGTHS, duration])].sort((x, y) => x - y).map((m) => <option key={m} value={m}>{minutesLabel(m)}</option>)}
                  </Select>
                </Field>
                <Field label="Runs for" hint="Starting with the next one">
                  <Select value={weeks} onChange={(v) => setWeeks(Number(v))}>
                    {[1, 2, 4, 6, 8, 12].map((w) => <option key={w} value={w}>{w} week{w === 1 ? "" : "s"}</option>)}
                  </Select>
                </Field>
              </Section>
              <Section title="Seats and price">
                <Field label="Seats" error={show("capacity")}><NumberInput value={capacity} onChange={setCapacity} min={1} max={200} suffix="seats" invalid={!!show("capacity")} /></Field>
                <Field label="Drop-in price" error={show("price")}><NumberInput value={price} onChange={setPrice} min={5} prefix="$" invalid={!!show("price")} /></Field>
                <p className="col-span-2 -mt-1 text-[12px] leading-[1.4] text-muted">Empty seats go on Open Seats under your Offering rules.</p>
              </Section>
            </>
          )}

          {(mode === "move" || mode === "pause") && (
            noClasses ? <p className="t-body text-muted">No upcoming classes to {mode}.</p> : (
              <>
                <Section title="Class">
                  <Field wide label="Which class"><ClassPicker classes={data.classes} value={slotKey} onChange={pickClass} /></Field>
                </Section>
                {picked && (
                  <Section title="Now">
                    <NowCard c={picked} />
                  </Section>
                )}
                {mode === "move" ? (
                  <Section title="Move to">
                    <Field label="Day" error={show("same")}><Select value={dow} onChange={(v) => setDow(Number(v))} invalid={!!show("same")}>{DAY_OPTIONS}</Select></Field>
                    <Field label="Starts"><Select value={hour} onChange={(v) => setHour(Number(v))} invalid={!!show("same")}>{HOUR_OPTIONS}</Select></Field>
                    <Field label="Name" error={show("moveTitle")} hint={picked && moveTitle.trim() && moveTitle.trim() !== picked.title ? `Renamed from ${picked.title}` : "Keep it, or rename it for the new time"}>
                      <input aria-invalid={!!show("moveTitle") || undefined} className={field} value={moveTitle} maxLength={60} onChange={(e) => setMoveTitle(e.target.value)} />
                    </Field>
                    <Field label="Instructor" optional>
                      <input className={field} value={moveInstructor} maxLength={60} placeholder="Who teaches it" onChange={(e) => setMoveInstructor(e.target.value)} />
                    </Field>
                    <p className="col-span-2 -mt-1 text-[12px] leading-[1.4] text-muted">
                      Booked guests keep their seat. Next you&apos;ll get a checklist: tell them, update {data.bookingTool} and your website, confirm the instructor, and fix automations that mention it.
                    </p>
                  </Section>
                ) : (
                  <Section title="How long">
                    <Field wide label="Pause for" hint="Dates that already have bookings stay on the schedule.">
                      <Select value={weeks} onChange={(v) => setWeeks(Number(v))}>
                        {[1, 2, 4, 6, 8].map((w) => <option key={w} value={w}>{w} week{w === 1 ? "" : "s"}</option>)}
                      </Select>
                    </Field>
                  </Section>
                )}
              </>
            )
          )}

          {mode === "pack" && (
            <>
              <Section title="The pack">
                <Field wide label="Pack name" error={show("name")}>
                  <input aria-invalid={!!show("name") || undefined} className={field} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Classes" error={show("count")}><NumberInput value={count} onChange={setCount} min={2} max={50} suffix="classes" invalid={!!show("count")} /></Field>
                <Field label="Price" error={show("packPrice")}><NumberInput value={packPrice} onChange={setPackPrice} min={10} prefix="$" invalid={!!show("packPrice")} /></Field>
                <Field label="Valid for">
                  <Select value={validDays} onChange={(v) => setValidDays(Number(v))}>
                    {[30, 60, 90, 180, 365].map((d) => <option key={d} value={d}>{d} days</option>)}
                  </Select>
                </Field>
                <Field label="Who it's for">
                  <Select value={audience} onChange={(v) => setAudience(v as Audience)}>
                    {(Object.keys(data.audiences) as Audience[]).map((k) => <option key={k} value={k}>{data.audiences[k]} ({data.audienceSizes[k]})</option>)}
                  </Select>
                </Field>
              </Section>
              <Section title="Good for">
                <div className="col-span-2 flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    <Chip on={anyClass} onClick={() => setAnyClass(true)}>Any class</Chip>
                    <Chip on={!anyClass} onClick={() => setAnyClass(false)}>Only some classes</Chip>
                  </div>
                  {!anyClass && (
                    <div className="flex flex-wrap gap-2 rounded-[20px] bg-[#f6f7f8] p-3">
                      {data.classes.map((c) => (
                        <Chip key={c.key} on={covers.includes(c.key)} onClick={() => setCovers((l) => (l.includes(c.key) ? l.filter((k) => k !== c.key) : [...l, c.key]))}>
                          {c.title} · {when(c.dow, c.hour, c.minute)}
                        </Chip>
                      ))}
                    </div>
                  )}
                  {show("covers") && <span className="text-[12px] text-[#1f4f80]">{show("covers")}</span>}
                </div>
              </Section>
              {quote && (
                <div className="flex flex-col gap-3 rounded-[20px] bg-[#f6f7f8] px-5 py-4">
                  <div className="grid grid-cols-3 gap-4">
                    <QuoteCell label="Per class" value={usd(quote.perClassUsd)} sub={`${quote.discountPct}% off ${usd(quote.dropInUsd)}`} />
                    <QuoteCell label="On Bilt" value={`${quote.pointsPrice.toLocaleString()} pts`} sub={`or ${usd(packPrice)}`} />
                    <QuoteCell label="Likely buyers" value={String(quote.buyers)} sub={`${usd(quote.revenueUsd)} up front`} />
                  </div>
                  <span><Simulated what="Buyers estimated from your guests' visits" /></span>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline px-8 py-5">
          <span className={`min-w-0 flex-1 text-[12px] ${err || (tried && firstMissing) ? "text-[#1f4f80]" : "text-muted"}`} role={err ? "alert" : undefined}>
            {err ?? (firstMissing ? (tried ? firstMissing : "Fields not marked Optional are required") : "")}
          </span>
          <div className="flex gap-2">
            <Button size="lg" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button size="lg" disabled={busy || noClasses} onClick={() => void save()}>{busy ? "Saving…" : cta}</Button>
          </div>
        </footer>
      </div>
    </div>
  );
}


function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex h-10 items-center rounded-full px-4 text-[14px] transition-colors duration-200 ${on ? "bg-primary text-on-primary" : "bg-[#f2f4f5] text-ink hover:bg-[#e7e9eb]"}`}>
      {children}
    </button>
  );
}

function QuoteCell({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="t-label text-muted">{label}</span>
      <span className="t-mono text-[20px] text-ink">{value}</span>
      <span className="t-label text-muted">{sub}</span>
    </div>
  );
}

type Quote = { dropInUsd: number; fullUsd: number; discountPct: number; perClassUsd: number; pointsPrice: number; audienceSize: number; buyers: number; revenueUsd: number };
function usePackQuote(studioId: string, q: { classCount: number; priceUsd: number; slotKeys: string[] | null; audience: Audience } | null) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const key = q ? JSON.stringify(q) : null;
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => {
      fetch(`/api/partner/${studioId}/packs/quote`, { method: "POST", headers: { "content-type": "application/json" }, body: key })
        .then((r) => r.json()).then(setQuote).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [studioId, key]);
  return quote;
}

/** What the owner has changed: schedule changes with Undo, and class packs with Pause / Resume. */
export function YourPlan({ studioId, data }: { studioId: string; data: ScheduleData }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const active = data.changes.filter((c) => c.status === "active");
  if (!active.length && !data.packs.length) return null;
  async function run(id: string, fn: () => Promise<unknown>) {
    setBusy(id); setErr(null);
    try { await fn(); dataChanged(); } catch (e) { setErr(e instanceof Error ? e.message : "Failed"); } finally { setBusy(null); }
  }
  return (
    <div className="mt-6 flex flex-col gap-2 border-t border-hairline pt-5">
      <span className="t-small font-medium text-ink">In your plan</span>
      {active.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-[16px] border border-primary bg-surface p-3 pl-4">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-[12px] text-on-primary">✓</span>
          <span className="min-w-0 flex-1 t-small text-ink">{c.summary}</span>
          <Button variant="ghost" disabled={busy === c.id} onClick={() => void run(c.id, () => send(`/api/partner/${studioId}/schedule/${c.id}`, "DELETE"))}>Undo</Button>
          {c.followUps.length > 0 && (
            <div className="w-full pl-11">
              <span className="t-label text-muted">Still to do · {c.followUps.filter((f) => f.done).length} of {c.followUps.length}</span>
              <ul className="mt-1.5 flex flex-col gap-1">
                {c.followUps.map((f) => (
                  <li key={f.id}>
                    <label className="flex cursor-pointer items-start gap-2.5 t-small">
                      <input type="checkbox" checked={f.done} disabled={busy === c.id} className="mt-1 h-4 w-4 accent-[#000a14]"
                        onChange={(e) => void run(c.id, () => send(`/api/partner/${studioId}/schedule/${c.id}`, "PATCH", { followUpId: f.id, done: e.target.checked }))} />
                      <span className={f.done ? "text-muted line-through" : "text-ink"}>{f.text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ))}
      {data.packs.map((p) => (
        <div key={p.id} className={`flex flex-wrap items-center gap-3 rounded-[16px] border p-3 pl-4 ${p.status === "live" ? "border-primary bg-surface" : "border-hairline bg-subtle-bg"}`}>
          <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-medium ${p.status === "live" ? "bg-primary text-on-primary" : "bg-surface text-ink"}`}>{p.classCount}×</span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="t-small font-medium text-ink">{p.name} · {usd(p.priceUsd)} or {p.pointsPrice.toLocaleString()} pts</span>
            <span className="t-label text-muted">{p.classCount} classes, valid {p.validDays} days · {p.sold} sold · about {p.quote.buyers} likely buyers</span>
          </span>
          <Badge tone={p.status === "live" ? "positive" : "neutral"}>{p.status === "live" ? "Selling" : "Paused"}</Badge>
          <Button variant="ghost" disabled={busy === p.id} onClick={() => void run(p.id, () => send(`/api/partner/${studioId}/packs/${p.id}`, "PATCH", { status: p.status === "live" ? "paused" : "live" }))}>
            {p.status === "live" ? "Pause" : "Resume"}
          </Button>
          {p.sold === 0 && <Button variant="ghost" disabled={busy === p.id} onClick={() => void run(p.id, () => send(`/api/partner/${studioId}/packs/${p.id}`, "DELETE"))}>Delete</Button>}
        </div>
      ))}
      {err && <p className="t-small text-warning" role="alert">{err}</p>}
    </div>
  );
}

/** The three ways in when there's no suggestion to start from. */
export function ScheduleButtons({ onOpen }: { onOpen: (o: EditorOpen) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => onOpen({ mode: "add" })}>New class</Button>
      <Button variant="secondary" onClick={() => onOpen({ mode: "move" })}>Move a class</Button>
      <Button variant="secondary" onClick={() => onOpen({ mode: "pack" })}>Class pack</Button>
    </div>
  );
}

/** For studios without suggestions (Open Seats only, or nothing to suggest): the schedule tools on their own. */
export function ScheduleCard({ studioId }: { studioId: string }) {
  const data = useScheduleData(studioId);
  const [editor, setEditor] = useState<EditorOpen | null>(null);
  return (
    <div className={`${card} flex flex-col p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="t-h3 text-ink">Your schedule</span>
          <span className="t-small text-muted">{data ? `${data.classes.length} weekly class${data.classes.length === 1 ? "" : "es"}. Add, move or pause one, or sell a class pack.` : "Loading your classes…"}</span>
        </div>
        <ScheduleButtons onOpen={setEditor} />
      </div>
      {data && <YourPlan studioId={studioId} data={data} />}
      {data && editor && <ScheduleEditor key={JSON.stringify(editor)} studioId={studioId} data={data} open={editor} onClose={() => setEditor(null)} />}
    </div>
  );
}
