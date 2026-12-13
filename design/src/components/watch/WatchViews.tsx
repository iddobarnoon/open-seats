"use client";

import Link from "next/link";
import { useState } from "react";
import { Countdown, L } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";
import { pointsFor } from "@/lib/listings";
import { ACTIVITY, WATCH_CAP, type Activity, type MatchState, type Watch, type WatchStatus } from "@/components/watch/watches";

/* Your concierge, round 2 (Kaya, Dec 13: "it looks so bad ... a wall of text ... stack it like a phone's notification
   system, expand and collapse"). Activity is notification stacks grouped by watch; Watches are short tiles; Settings
   are one quiet list. Every line earns its place: details live one tap deeper. Sample data. */

export function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label?: string }) {
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick(); }} aria-pressed={on} aria-label={label} className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors ${on ? "bg-[#000a14]" : "bg-[#d9dcdf]"}`}>
      <span className={`absolute top-[3px] size-5 rounded-full bg-white shadow-sm transition-all ${on ? "left-[21px]" : "left-[3px]"}`} />
    </button>
  );
}

/* The one mark for anything the concierge wrote or decided (Kaya, Dec 13: "clear visual indicators of AI output").
   It's the concierge's service bell, the same one as the Your concierge nav item (Kaya, Dec 13: "this should be the bell"). */
export function AiMark({ size = 14, className = "" }: { size?: number; className?: string }) {
  return <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}><path d="M10 7V5.2M8.3 5h3.4M4 14.5a6 6 0 0 1 12 0M2.5 14.5h15" /></svg>;
}

const I = {
  eye: <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" /><circle cx="8" cy="8" r="2" /></svg>,
  clock: <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="8" r="6" /><path d="M8 4.8V8l2.2 1.4" strokeLinecap="round" /></svg>,
  spark: <AiMark size={16} />,
  alert: <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M8 4.5v4.2M8 11.2v.1" /><circle cx="8" cy="8" r="6" /></svg>,
  chev: <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 6l4 4 4-4" /></svg>,
};

/* ---------- Activity: one list, newest first ----------
   (Kaya, Dec 13: "I don't like the notification stacking. It should just be ordered by recency.") A plain inbox: day
   headers, one row per event, a hairline between rows. Black titles; the only colour is the unread dot, the urgent
   timer and the red problem icon. Buttons only on rows that need you now. */

const MATCH: Record<MatchState, string> = { open: "Seat opened", saved: "Saved for you", booked: "Booked", passed: "You passed", gone: "Sold out before you saw it" };
const DAY = { Today: 0, Yesterday: 1, Earlier: 2 } as const;
/* Minutes for sorting: later times first within a day; "Dec 7" by date. */
const rank = (a: Activity) => {
  const t = a.at.match(/(\d+):(\d+) (AM|PM)/);
  if (t) return ((+(t[1] ?? 0) % 12) + (t[3] === "PM" ? 12 : 0)) * 60 + +(t[2] ?? 0);
  const d = a.at.match(/(\d+)$/);
  return d ? +(d[1] ?? 0) : 0;
};
const sortNewest = (xs: Activity[]) => [...xs].sort((a, b) => DAY[a.day] - DAY[b.day] || rank(b) - rank(a));

/* Needs you rows, Instagram follow-request style (Kaya, Dec 13): photo, two short lines, and the buttons on the
   right, a dark primary next to a grey secondary. The countdown sits in the text line. */
function Note({ a, watchName, onState, onFix, top }: { a: Activity; watchName: string; onState: (s: MatchState) => void; onFix: () => void; top: boolean }) {
  const unread = "unread" in a && a.unread;
  const pri = "h-8 shrink-0 whitespace-nowrap rounded-[10px] bg-[#000a14] px-3.5 text-[13px] font-semibold text-white grid place-items-center hover:bg-[#1a2430]";
  const sec = "h-8 shrink-0 whitespace-nowrap rounded-[10px] bg-[#eef0f2] px-3.5 text-[13px] font-semibold text-[#000a14] hover:bg-[#e3e6e9]";
  const pay = (id: string) => `/desktop/chat?q=${encodeURIComponent("Hold it for me")}&ctx=${id}&setup=order`;
  let icon: React.ReactNode, title: React.ReactNode, body: React.ReactNode, actions: React.ReactNode = null;
  if (a.kind === "match") {
    const l = L(a.listing);
    const dim = a.state === "gone" || a.state === "passed";
    icon = <span className={`block size-full overflow-hidden rounded-full ${dim ? "opacity-50 grayscale" : ""}`}><Art l={l} small /></span>;
    title = <>{MATCH[a.state]} <span className="font-normal text-[#6b6b6b]">· {l.merchant.replace(/\.$/, "")}</span></>;
    body = a.state === "saved" ? <>{a.slot} · <span className="font-medium tabular-nums text-[#c8321f]"><Countdown minutes={10} /> left</span></> : <>{a.slot} · {a.seats === 1 ? "1 seat" : `${a.seats} seats`} · {pointsFor(l.price * a.seats).toLocaleString()} pts</>;
    if (top && a.state === "open") actions = <><button onClick={() => onState("saved")} className={pri}>Save</button><button onClick={() => onState("passed")} className={sec}>Pass</button></>;
    if (top && a.state === "saved") actions = <><Link href={pay(a.listing)} className={pri}>Pay</Link><button onClick={() => onState("passed")} className={sec}>Let go</button></>;
  } else if (a.kind === "problem") {
    icon = <span className="grid size-full place-items-center rounded-full bg-[#fdecea] text-[#c8321f]">{I.alert}</span>;
    title = <>{watchName} paused</>;
    body = <>Bilt sign-in expired</>;
    if (top) actions = <button onClick={onFix} className={pri}>Sign in</button>;
  } else if (a.kind === "reminder") {
    icon = <span className="grid size-full place-items-center rounded-full bg-[#f0f1f2] text-[#3d4247]">{I.clock}</span>;
    title = a.title; body = a.body;
  } else if (a.kind === "pick") {
    icon = <span className="grid size-full place-items-center rounded-full bg-[#f0f7fe] text-[#1f5a85]">{I.spark}</span>;
    title = a.title; body = a.body;
  }
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="relative size-11 shrink-0">{icon}{unread && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[#4b78b8] ring-2 ring-white" aria-label="Unread" />}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14.5px] font-semibold">{title}</p>
        <p className="truncate text-[13px] text-[#6b6b6b]">{body} <span className="text-[#9a9da0]">· {a.at}</span></p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  );
}

/* Activity, round 4 (Kaya, Dec 13: "visually overstimulating ... how Instagram does notifications is not bad").
   Instagram's shape: everything that needs you collapses into one row at the top that opens its own page (like
   Follow requests); the feed below is one-sentence rows with no buttons, an icon on the left and the listing's photo
   on the right. */
/* The "running out" reminder isn't repeated here: the saved seat's row already shows its countdown. */
const needsYou = (a: Activity) => a.kind === "problem" || (a.kind === "match" && (a.state === "open" || a.state === "saved"));

function Line({ a, watchName }: { a: Activity; watchName: string }) {
  const unread = "unread" in a && a.unread;
  let lead = "", rest = "", photo: string | null = null, icon = I.spark, tint = "bg-[#f0f7fe] text-[#1f5a85]";
  if (a.kind === "match") {
    const l = L(a.listing);
    lead = MATCH[a.state]; rest = `${l.title} at ${l.merchant.replace(/\.$/, "")}, ${a.slot}.`; photo = a.listing;
    icon = a.state === "booked" ? <span className="text-[13px] font-semibold">✓</span> : I.eye;
    tint = a.state === "booked" ? "bg-[#000a14] text-white" : "bg-[#f0f1f2] text-[#3d4247]";
  } else if (a.kind === "pick") { lead = a.title; rest = a.body; }
  else if (a.kind === "reminder") { lead = a.title; rest = a.body; icon = I.clock; tint = "bg-[#f0f1f2] text-[#3d4247]"; }
  else if (a.kind === "problem") { lead = `${watchName} paused`; rest = "Your Bilt sign-in expired."; icon = I.alert; tint = "bg-[#fdecea] text-[#c8321f]"; }
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className={`grid size-10 shrink-0 place-items-center rounded-full ${tint}`}>{icon}</span>
      <p className="min-w-0 flex-1 text-[14px] leading-[19px]"><b className="font-semibold">{lead}</b> <span className="text-[#3d4247]">{rest}</span> <span className="whitespace-nowrap text-[#9a9da0]">{a.at}</span></p>
      {unread && <span className="size-2 shrink-0 rounded-full bg-[#4b78b8]" aria-label="Unread" />}
      {photo && <span className={`size-11 shrink-0 overflow-hidden rounded-[8px] ${a.kind === "match" && (a.state === "gone" || a.state === "passed") ? "opacity-50 grayscale" : ""}`}><Art l={L(photo)} small /></span>}
    </div>
  );
}

export function ActivityView({ watches, onFix }: { watches: Watch[]; onFix: (id: string) => void }) {
  const [items, setItems] = useState<Activity[]>(ACTIVITY);
  const [page, setPage] = useState<"feed" | "needs">("feed");
  const onState = (id: string, state: MatchState) => setItems((xs) => xs.map((a) => (a.id === id && a.kind === "match" ? { ...a, state, unread: false } : a)));
  const watchName = (id: string) => watches.find((w) => w.id === id)?.what ?? "A watch";
  const needs = sortNewest(items.filter(needsYou));
  const feed = sortNewest(items.filter((a) => a.kind !== "quiet" && !needsYou(a)));
  const quiet = items.filter((a) => a.kind === "quiet").reduce((n, a) => n + (a.kind === "quiet" ? a.checks : 0), 0);
  const days = (["Today", "Yesterday", "Earlier"] as const).filter((d) => feed.some((a) => a.day === d));
  const DAYNAME = { Today: "Today", Yesterday: "Yesterday", Earlier: "Earlier this week" } as const;
  const first = needs[0];
  const firstText = !first ? "" : first.kind === "match" ? `${first.state === "saved" ? "A saved seat" : "An open seat"} at ${L(first.listing).merchant.replace(/\.$/, "")}` : first.kind === "problem" ? `${watchName(first.watch)} paused` : first.kind === "reminder" ? first.title : "";
  const needLine = needs.length > 1 ? `${firstText} and ${needs.length - 1} more` : firstText;
  const thumbs = needs.flatMap((a) => (a.kind === "match" ? [a.listing] : [])).slice(0, 2);

  if (page === "needs")
    return (
      <div className="os-fade">
        <button onClick={() => setPage("feed")} className="flex h-8 items-center gap-1 rounded-full bg-[#f0f1f2] pl-2 pr-3 text-[13px] font-medium hover:bg-[#e6e8eb]"><span className="rotate-90">{I.chev}</span>Activity</button>
        <h2 className="mt-5 text-[20px] font-semibold">Needs you</h2>
        <p className="mt-1 text-[13.5px] text-[#6b6b6b]">Saved seats run out after 10 minutes. Nothing is charged until you pay.</p>
        <div className="mt-2 divide-y divide-[#f0f1f2]">
          {needs.map((a) => <Note key={a.id} a={a} watchName={"watch" in a ? watchName(a.watch) : ""} top onState={(st) => onState(a.id, st)} onFix={() => { if ("watch" in a) onFix(a.watch); setItems((xs) => xs.filter((x) => x.id !== a.id)); }} />)}
          {needs.length === 0 && <p className="py-10 text-center text-[14px] text-[#6b6b6b]">Nothing needs you right now.</p>}
        </div>
      </div>
    );

  return (
    <div>
      {needs.length > 0 && (
        <button onClick={() => setPage("needs")} className="flex w-full items-center gap-3 rounded-[16px] py-2.5 text-left active:scale-100 hover:bg-[#fafafa]">
          <span className="relative h-10 w-10 shrink-0">
            {thumbs.length > 1 ? <>
              <span className="absolute left-0 top-0 size-7 overflow-hidden rounded-full ring-2 ring-white"><Art l={L(thumbs[1] ?? "")} small /></span>
              <span className="absolute bottom-0 right-0 size-7 overflow-hidden rounded-full ring-2 ring-white"><Art l={L(thumbs[0] ?? "")} small /></span>
            </> : <span className="grid size-10 place-items-center rounded-full bg-[#fdecea] text-[#c8321f]">{I.clock}</span>}
          </span>
          <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">Needs you</span><span className="block truncate text-[13px] text-[#6b6b6b]">{needLine}</span></span>
          <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#e0533d] px-1.5 text-[11px] font-semibold text-white">{needs.length}</span>
          <span className="-rotate-90 text-[#9a9da0]">{I.chev}</span>
        </button>
      )}
      {days.map((d) => (
        <section key={d} className="mt-5">
          <h3 className="text-[15px] font-semibold">{DAYNAME[d]}</h3>
          <div className="mt-1">{feed.filter((a) => a.day === d).map((a) => <Line key={a.id} a={a} watchName={"watch" in a ? watchName(a.watch) : ""} />)}</div>
        </section>
      ))}
      {quiet > 0 && <p className="mt-6 text-[12.5px] text-[#9a9da0]">{quiet} other checks found nothing new, so you weren&rsquo;t pinged.</p>}
    </div>
  );
}

/* ---------- Watches: short tiles ---------- */

const STATUS: Record<WatchStatus, { label: string; dot: string; text: string }> = {
  watching: { label: "Watching", dot: "bg-[#5fb6f0]", text: "text-[#1f5a85]" },
  attention: { label: "Needs you", dot: "bg-[#e0533d]", text: "text-[#9b2c1f]" },
  paused: { label: "Paused", dot: "bg-[#b3b7bb]", text: "text-[#6b6b6b]" },
  done: { label: "Done", dot: "bg-[#000a14]", text: "text-[#3d4247]" },
};
const ans = (w: Watch, k: string) => w.answers?.find(([x]) => x === k)?.[1];
/* Three short facts instead of the whole sentence: day, time, price. */
const brief = (w: Watch) => {
  const bits = [ans(w, "Day"), ans(w, "Time"), ans(w, "Price")?.replace(/^Up to /, "≤ ").replace(/ a seat$/, "")].filter((x): x is string => !!x && !/^any/i.test(x));
  return bits.length ? bits.join(" · ") : w.detail;
};

/* Watches, round 3 (Kaya, Dec 13: tiles "feel kind of odd"). Same calm rows as Activity: photo from its latest match
   on the left, name and three facts, the on/off switch on the right. A watch that needs you says so in red text. */
const photoFor = (w: Watch) => { for (const a of ACTIVITY) if (a.kind === "match" && a.watch === w.id) return a.listing; return null; };
function Tile({ w, onOpen, onToggle, onFix }: { w: Watch; onOpen: () => void; onToggle: () => void; onFix: () => void }) {
  const ph = photoFor(w);
  const dim = w.status === "paused" || w.status === "done";
  const meta = w.status === "attention" ? null : `${w.matches ?? 0} ${w.matches === 1 ? "match" : "matches"}${w.status === "paused" ? " · paused" : w.status === "done" ? " · done" : ""}${w.action === "hold" ? " · saves seats" : ""}`;
  return (
    <div role="button" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === "Enter" && onOpen()} className="-mx-2 flex cursor-pointer items-center gap-3.5 rounded-[16px] px-2 py-3 hover:bg-[#fafafa]">
      <span className={`relative size-12 shrink-0 overflow-hidden rounded-[12px] ${dim ? "opacity-50 grayscale" : ""}`}>{ph ? <Art l={L(ph)} small /> : <span className="grid size-full place-items-center bg-[#f0f1f2] text-[#3d4247]">{I.eye}</span>}</span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[15px] font-medium ${dim ? "text-[#6b6b6b]" : ""}`}>{w.what}</span>
        <span className="block truncate text-[13px] text-[#6b6b6b]">{brief(w)}</span>
        {w.status === "attention"
          ? <span className="mt-0.5 block text-[12.5px] text-[#c8321f]">Stopped: Bilt sign-in expired · <button onClick={(e) => { e.stopPropagation(); onFix(); }} className="font-medium underline underline-offset-2 active:scale-100">Sign in again</button></span>
          : <span className="mt-0.5 block text-[12.5px] text-[#9a9da0]">{meta}</span>}
      </span>
      {(w.status === "watching" || w.status === "paused") && <Toggle label={`Watch ${w.what}`} on={w.status === "watching"} onClick={onToggle} />}
    </div>
  );
}

/* A sideways row that fades at whichever edge has more to scroll, never a hard cut (Kaya, Dec 13). */
function FadeRow({ children }: { children: React.ReactNode }) {
  const [edge, setEdge] = useState({ l: false, r: true });
  const on = (el: HTMLDivElement) => setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  const mask = `linear-gradient(to right, ${edge.l ? "transparent" : "#000"} 0, #000 ${edge.l ? "48px" : "0"}, #000 calc(100% - ${edge.r ? "48px" : "0px"}), ${edge.r ? "transparent" : "#000"} 100%)`;
  return <div ref={(el) => { if (el && edge.r && el.scrollWidth <= el.clientWidth) setEdge({ l: false, r: false }); }} onScroll={(e) => on(e.currentTarget)} className="no-scrollbar -mx-1 mt-2.5 flex gap-2.5 overflow-x-auto px-1 pb-1" style={{ maskImage: mask, WebkitMaskImage: mask }}>{children}</div>;
}

export function WatchesView({ watches, setWatches, open, setOpen }: { watches: Watch[]; setWatches: (f: (ws: Watch[]) => Watch[]) => void; open: string | null; setOpen: (id: string | null) => void }) {
  const [showDone, setShowDone] = useState(false);
  const upd = (id: string, f: (w: Watch) => Watch) => setWatches((ws) => ws.map((w) => (w.id === id ? f(w) : w)));
  const fix = (id: string) => upd(id, (x) => ({ ...x, status: "watching", checked: "just now", note: "Back on · watching" }));
  const toggle = (id: string) => upd(id, (x) => ({ ...x, status: x.status === "watching" ? "paused" : "watching" }));
  const mine = watches.filter((w) => w.lane === "you"), picks = watches.filter((w) => w.lane === "concierge");
  const live = mine.filter((w) => w.status !== "done");
  const done = mine.filter((w) => w.status === "done");
  const order: WatchStatus[] = ["attention", "watching", "paused"];
  const cur = watches.find((w) => w.id === open);
  if (cur) return <WatchDetail w={cur} onBack={() => setOpen(null)} onToggle={() => toggle(cur.id)} onFix={() => fix(cur.id)} onDelete={() => { setWatches((ws) => ws.filter((w) => w.id !== cur.id)); setOpen(null); }} />;
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        {/* "4 of 10" read as nonsense (Kaya, Dec 13). Say what it counts; mention the limit only when it's close. */}
        <p className="text-[13px] text-[#6b6b6b]"><span className="font-medium text-[#000a14]">{live.length} {live.length === 1 ? "watch" : "watches"}</span>{live.length >= WATCH_CAP - 2 ? ` · you can have up to ${WATCH_CAP}` : ""}<span className="block text-[12px] text-[#9a9da0]">Watches save seats or tell you. They never pay.</span></p>
        <Link href="/desktop/chat?q=Let%20me%20know%20when%20a%20seat%20opens" className="grid h-9 shrink-0 place-items-center rounded-full bg-[#000a14] px-4 text-[13.5px] font-medium text-white hover:bg-[#1a2430]">+ New watch</Link>
      </div>
      <div className="mt-3 flex flex-col">
        {[...live].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((w) => <Tile key={w.id} w={w} onOpen={() => setOpen(w.id)} onToggle={() => toggle(w.id)} onFix={() => fix(w.id)} />)}
      </div>
      {done.length > 0 && (
        <div className="mt-4">
          <button onClick={() => setShowDone(!showDone)} className="flex items-center gap-1 text-[13px] font-medium text-[#6b6b6b] hover:text-[#000a14]">Done · {done.length}<span className={`transition-transform ${showDone ? "rotate-180" : ""}`}>{I.chev}</span></button>
          {showDone && <div className="os-reveal mt-1 flex flex-col">{done.map((w) => <Tile key={w.id} w={w} onOpen={() => setOpen(w.id)} onToggle={() => {}} onFix={() => {}} />)}</div>}
        </div>
      )}
      {picks.length > 0 && (
        <section className="mt-9">
          <h3 className="text-[13px] font-medium text-[#6b6b6b]">Suggested for you</h3>
          <FadeRow>
            {picks.map((w) => (
              <div key={w.id} className="flex w-[220px] shrink-0 flex-col rounded-[20px] bg-[#f6f7f8] p-3.5">
                <span className="text-[#1f5a85]">{I.spark}</span>
                <p className="mt-2 text-[14.5px] font-semibold leading-snug">{w.what}</p>
                <p className="mt-0.5 line-clamp-2 text-[12.5px] leading-[17px] text-[#6b6b6b]">{w.note}</p>
                <div className="mt-3 flex items-center gap-1.5">
                  <button disabled={live.length >= WATCH_CAP} onClick={() => upd(w.id, (x) => ({ ...x, lane: "you", note: "Added from suggestions", checked: "just now", checks: 0, matches: 0 }))} className="h-8 rounded-full bg-white px-3 text-[12.5px] font-medium shadow-[0_0_0_1px_#e1e4e6] hover:shadow-[0_0_0_1px_#b3b7bb] disabled:opacity-40">+ Watch</button>
                  <button onClick={() => setWatches((ws) => ws.filter((x) => x.id !== w.id))} className="h-8 rounded-full px-2.5 text-[12.5px] text-[#8f9294] hover:text-[#000a14]">Not for me</button>
                </div>
              </div>
            ))}
          </FadeRow>
        </section>
      )}
    </div>
  );
}

function WatchDetail({ w, onBack, onToggle, onFix, onDelete }: { w: Watch; onBack: () => void; onToggle: () => void; onFix: () => void; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const runs = ACTIVITY.filter((a) => a.kind === "match" && a.watch === w.id);
  const s = STATUS[w.status];
  const facts = (w.answers ?? [["Looking for", w.what], ["Details", w.detail]]).filter(([k]) => k !== "Looking for");
  return (
    <div>
      <button onClick={onBack} className="flex h-8 items-center gap-1 rounded-full bg-[#f0f1f2] pl-2 pr-3 text-[13px] font-medium hover:bg-[#e6e8eb]"><span className="rotate-90">{I.chev}</span>Watches</button>
      <div className="mt-5 flex items-start justify-between gap-4">
        <div>
          <p className={`flex items-center gap-1.5 text-[12.5px] font-medium ${s.text}`}><span className={`size-1.5 rounded-full ${s.dot}`} />{s.label}{w.started && <span className="font-normal text-[#8f9294]">· since {w.started}</span>}</p>
          <h2 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.015em]">{w.what}</h2>
        </div>
        {(w.status === "watching" || w.status === "paused") && <Toggle label="Watching" on={w.status === "watching"} onClick={onToggle} />}
      </div>
      {w.status === "attention" && <div className="mt-4 flex items-center gap-3 rounded-[18px] bg-[#fdf3f1] p-3.5 pl-4 text-[14px]"><span className="flex-1">{w.problem}</span><button onClick={onFix} className="h-8 shrink-0 rounded-full bg-[#000a14] px-3.5 text-[13px] font-medium text-white">Sign in again</button></div>}

      <div className="mt-5 flex gap-6 text-[13px] text-[#6b6b6b]">
        <span><b className="block text-[20px] font-semibold text-[#000a14]">{w.matches ?? 0}</b>matches</span>
        <span><b className="block text-[20px] font-semibold text-[#000a14]">{(w.checks ?? 0).toLocaleString()}</b>checks</span>
        <span><b className="block text-[20px] font-semibold text-[#000a14]">{w.checked ?? "—"}</b>last check</span>
      </div>

      <section className="mt-7">
        <div className="flex items-center justify-between"><h3 className="text-[15px] font-semibold">Looking for</h3><Link href={`/desktop/chat?q=${encodeURIComponent(`Let me know when ${w.what.toLowerCase()} opens`)}`} className="text-[13px] font-medium text-[#3d64a0] hover:underline">Edit</Link></div>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {facts.map(([k, v]) => <span key={k} title={k} className="rounded-full bg-[#f0f1f2] px-3 py-1.5 text-[13px]"><span className="text-[#6b6b6b]">{k} </span><span className="font-medium">{v}</span></span>)}
        </div>
      </section>

      <section className="mt-7">
        <h3 className="text-[15px] font-semibold">History</h3>
        <div className="mt-1 divide-y divide-[#f0f1f2]">
          {runs.map((a) => a.kind === "match" && <Note key={a.id} a={a} watchName={w.what} top={false} onState={() => {}} onFix={() => {}} />)}
          <p className="px-1 text-[12.5px] text-[#9a9da0]">{runs.length ? "Every other check found nothing new." : "No matches yet."}</p>
        </div>
      </section>

      <div className="mt-8 border-t border-[#eef0f1] pt-4 text-[13.5px]">
        {confirm ? <div className="flex items-center gap-4"><span className="flex-1">Delete this watch? Past matches stay in Activity.</span><button onClick={onDelete} className="font-medium text-[#9b2c1f]">Delete</button><button onClick={() => setConfirm(false)} className="text-[#6b6b6b]">Keep</button></div>
          : <button onClick={() => setConfirm(true)} className="text-[#9b2c1f]">Delete watch</button>}
      </div>
    </div>
  );
}

/* ---------- Alert settings: one quiet list ---------- */

function Row({ t, sub, on, flip }: { t: string; sub?: string; on: boolean; flip: () => void }) {
  return <div className="flex min-h-[54px] items-center gap-4 px-4 py-2.5"><span className="min-w-0 flex-1"><span className="block text-[15px]">{t}</span>{sub && <span className="text-[12.5px] text-[#8f9294]">{sub}</span>}</span><Toggle label={t} on={on} onClick={flip} /></div>;
}
function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="px-1 text-[13px] font-medium text-[#6b6b6b]">{title}</h3>
      <div className="mt-2 divide-y divide-[#f0f1f2] overflow-hidden rounded-[20px] bg-white ring-1 ring-[#e6e8ea]">{children}</div>
      {note && <p className="mt-2 px-1 text-[12.5px] text-[#8f9294]">{note}</p>}
    </section>
  );
}

export function AlertSettings() {
  const [ch, setCh] = useState({ push: true, email: false, inapp: true });
  const [ping, setPing] = useState("worth");
  const [quiet, setQuiet] = useState(true);
  const [group, setGroup] = useState(true);
  const [rem, setRem] = useState({ start: true, pay: true });
  const FREQ: [string, string][] = [["worth", "When it’s worth it"], ["weekly", "Weekly roundup"], ["all", "Every match"]];
  return (
    <div className="flex flex-col gap-7">
      <section>
        <h3 className="px-1 text-[13px] font-medium text-[#6b6b6b]">How often</h3>
        <div className="mt-2 grid grid-cols-3 rounded-full bg-[#f0f1f2] p-1">
          {FREQ.map(([k, t]) => <button key={k} onClick={() => setPing(k)} className={`h-9 rounded-full text-[13.5px] font-medium transition-colors ${ping === k ? "bg-white shadow-[0_1px_3px_rgba(0,10,20,0.12)]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>{t}</button>)}
        </div>
        <p className="mt-2 px-1 text-[12.5px] text-[#8f9294]">{ping === "worth" ? "About one a day at most." : ping === "weekly" ? "Sundays at 10 AM." : "As they happen."} Saved seats always ping right away.</p>
      </section>
      <Group title="Send alerts to" note="Off here doesn’t stop watching. Matches still land in Activity.">
        <Row t="Push" on={ch.push} flip={() => setCh((c) => ({ ...c, push: !c.push }))} />
        <Row t="Email" on={ch.email} flip={() => setCh((c) => ({ ...c, email: !c.email }))} />
        <Row t="In Bilt" sub="The red dot on your profile" on={ch.inapp} flip={() => setCh((c) => ({ ...c, inapp: !c.inapp }))} />
      </Group>
      <Group title="Fewer interruptions">
        <Row t="Quiet hours" sub="10 PM – 8 AM" on={quiet} flip={() => setQuiet(!quiet)} />
        <Row t="Group matches from one watch" on={group} flip={() => setGroup(!group)} />
      </Group>
      <Group title="Reminders">
        <Row t="2 hours before it starts" on={rem.start} flip={() => setRem((r) => ({ ...r, start: !r.start }))} />
        <Row t="Saved seat running out" sub="With 3 minutes left" on={rem.pay} flip={() => setRem((r) => ({ ...r, pay: !r.pay }))} />
      </Group>
    </div>
  );
}
