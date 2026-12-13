"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon, Wordmark } from "@/components/desktop/Shell";
import { Art } from "@/components/SeatCard";
import { milesOf } from "@/components/desktop/ExperienceFeed";
import { LISTINGS, pointsFor, type Listing } from "@/lib/listings";

/* Generative UI directions for the concierge (Kaya, Dec 13: "different components that are established and then,
   depending on what's requested, it generates UI tailored for that ... explore a few directions"). The concierge
   has a fixed set of components; for each request it writes a small spec (which components, in what order, with what
   data) and the app renders it. Four directions differ in how that spec is laid out. Each answers the same three
   requests so they can be compared, and "Show spec" reveals what the model would output. Sample data only. */

const by = (id: string) => LISTINGS.find((l) => l.id === id) as Listing;
const TIME: Record<string, string> = { "reformer-9": "7:00 PM", "wheel-101": "7:30 PM", "late-set": "9:30 PM", "sauna-social": "9:00 PM", "open-mic": "8:00 PM", "book-talk": "7:00 PM", "supper-club": "7:00 PM", "tuft-rug": "6:00 PM", "ramen-class": "2:00 PM", salsa: "7:00 PM" };
const pts = (l: Listing) => (l.price === 0 ? "Free" : `${pointsFor(l.price).toLocaleString()} pts`);

type Intent = "date" | "workout" | "points";
const ASKS: Record<Intent, string> = { date: "Date night Friday, under $80 each", workout: "A workout class tonight", points: "Use my 12,000 points this weekend" };
/* What the concierge found for each request. The same picks feed every direction. */
const FOUND: Record<Intent, { say: string; ids: string[]; alts: string[] }> = {
  date: { say: "A two-stop Friday: make something, then music. $60 each, under your $80.", ids: ["wheel-101", "late-set"], alts: ["supper-club", "open-mic", "salsa"] },
  workout: { say: "Three classes open tonight. Still Point is closest.", ids: ["reformer-9", "salsa", "sauna-social"], alts: [] },
  points: { say: "Your 12,000 points cover two of these, with points left over.", ids: ["sauna-social", "ramen-class", "tuft-rug", "salsa"], alts: [] },
};

/* ---------- Shared components: the fixed kit every direction draws from ---------- */
function Bell({ size = 28 }: { size?: number }) {
  return <span className="grid shrink-0 place-items-center rounded-full bg-[#f0f7fe]" style={{ width: size, height: size }}><Icon name="bell" size={size / 2} /></span>;
}
function You({ children }: { children: React.ReactNode }) {
  return <div className="flex justify-end"><p className="rounded-[18px] rounded-br-[6px] bg-[#000a14] px-4 py-2.5 text-[14.5px] text-white">{children}</p></div>;
}
function Pill({ children, on, onClick }: { children: React.ReactNode; on?: boolean; onClick?: () => void }) {
  return <button onClick={onClick} className={`h-8 rounded-full px-3 text-[13px] font-medium transition-colors ${on ? "bg-[#000a14] text-white" : "border border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>{children}</button>;
}
function Pts({ l }: { l: Listing }) {
  return <span className="rounded-full bg-[#99d5ff] px-2 py-0.5 text-[12px] font-semibold">{pts(l)}</span>;
}
function SeatCard({ l, action = "Hold" }: { l: Listing; action?: string }) {
  const [held, setHeld] = useState(false);
  return (
    <div className="overflow-hidden rounded-[14px] border border-[#ebedef] bg-white">
      <div className="h-[96px]"><Art l={l} /></div>
      <div className="p-3">
        <p className="truncate text-[13.5px] font-medium">{l.title}</p>
        <p className="mt-0.5 truncate text-[12px] text-[#6b6b6b]">{l.merchant} · {milesOf(l)} mi</p>
        <div className="mt-2 flex items-center justify-between"><Pts l={l} /><button onClick={() => setHeld(!held)} className={`h-7 rounded-full px-3 text-[12px] font-medium ${held ? "bg-[#99d5ff]" : "bg-[#000a14] text-white"}`}>{held ? "Held" : `${action} ${TIME[l.id]}`}</button></div>
      </div>
    </div>
  );
}
function MiniMap({ ids, focus, onPin, route }: { ids: string[]; focus?: string; onPin?: (id: string) => void; route?: boolean }) {
  const spots = ids.map((id, i) => ({ id, x: 22 + ((i * 37) % 60), y: 30 + ((i * 23) % 45) }));
  return (
    <div className="relative h-full min-h-[180px] overflow-hidden rounded-[14px] bg-[#eef1f3]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full">
        {[18, 46, 74].map((x) => <path key={x} d={`M${x} 0 L${x + 8} 100`} stroke="#fff" strokeWidth="2.5" />)}
        {[28, 62].map((y) => <path key={y} d={`M0 ${y} L100 ${y - 6}`} stroke="#fff" strokeWidth="2.5" />)}
        <path d="M0 88 Q50 78 100 90" stroke="#cfe6fb" strokeWidth="7" fill="none" />
        {route && spots.length > 1 && <path d={`M${spots.map((s) => `${s.x} ${s.y}`).join(" L")}`} stroke="#000a14" strokeWidth="0.8" strokeDasharray="2 1.5" fill="none" />}
      </svg>
      <span className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#000a14]" style={{ left: "50%", top: "70%" }} title="Home" />
      {spots.map((s, i) => (
        <button key={s.id} onClick={() => onPin?.(s.id)} className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[6px] text-[11px] font-semibold transition-all ${focus === s.id ? "size-7 bg-[#000a14] text-white" : "size-6 bg-[#99d5ff]"}`} style={{ left: `${s.x}%`, top: `${s.y}%` }}>{i + 1}</button>
      ))}
    </div>
  );
}
function PointsMeter({ total, used }: { total: number; used: number }) {
  const over = used > total;
  return (
    <div>
      <div className="flex justify-between text-[12.5px]"><span className="text-[#6b6b6b]">{used.toLocaleString()} of {total.toLocaleString()} pts</span><span className={over ? "text-[#c0392b]" : "font-medium"}>{over ? `${(used - total).toLocaleString()} over` : `${(total - used).toLocaleString()} left`}</span></div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#eef0f2]"><div className={`h-full rounded-full transition-all duration-300 ${over ? "bg-[#f3b3aa]" : "bg-[#99d5ff]"}`} style={{ width: `${Math.min(100, (used / total) * 100)}%` }} /></div>
    </div>
  );
}

/* ---------- Direction A · Block stack: the answer is a vertical stack of kit blocks in the thread ---------- */
function BlockStack({ intent }: { intent: Intent }) {
  const f = FOUND[intent];
  const [pick, setPick] = useState<string[]>(intent === "points" ? ["sauna-social", "ramen-class"] : []);
  const used = pick.reduce((s, id) => s + pointsFor(by(id).price), 0);
  return (
    <div className="flex gap-3">
      <Bell />
      <div className="min-w-0 flex-1 space-y-3">
        <p className="text-[14.5px]">{f.say}</p>
        {intent === "date" && (
          <div className="flex items-center gap-2 text-[13px]">{f.ids.map((id, i) => <span key={id} className="flex items-center gap-2">{i > 0 && <span className="text-[#c4c7ca]">&rarr;</span>}<span className="rounded-full bg-[#f3f4f5] px-3 py-1">{TIME[id]} · {by(id).merchant}</span></span>)}<span className="ml-auto font-medium">$60 each</span></div>
        )}
        {intent === "points" && <PointsMeter total={12000} used={used} />}
        <div className="grid grid-cols-2 gap-2.5">
          {f.ids.map((id) => intent === "points" ? (
            <div key={id} className={`relative rounded-[14px] ring-2 transition ${pick.includes(id) ? "ring-[#99d5ff]" : "ring-transparent"}`}><SeatCard l={by(id)} /><button onClick={() => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))} className="absolute left-2 top-2 h-7 rounded-full bg-white/90 px-2.5 text-[12px] font-medium">{pick.includes(id) ? "✓ In budget" : "+ Add"}</button></div>
          ) : <SeatCard key={id} l={by(id)} />)}
        </div>
        <div className="flex flex-wrap gap-1.5">{(intent === "date" ? ["Swap the first stop", "Something fancier", "Saturday instead"] : intent === "workout" ? ["Later tonight", "Closer to home", "Something calmer"] : ["One big night", "Save half", "Sunday only"]).map((q) => <Pill key={q}>{q}</Pill>)}</div>
      </div>
    </div>
  );
}

/* ---------- Direction B · One tailored widget: a single component shaped to the request ---------- */
function Tailored({ intent }: { intent: Intent }) {
  const f = FOUND[intent];
  const [stops, setStops] = useState(f.ids);
  const [slot, setSlot] = useState<string | null>(null);
  const [pick, setPick] = useState<string[]>(["sauna-social", "ramen-class"]);
  if (intent === "date") {
    const each = stops.reduce((s, id) => s + by(id).price, 0);
    return (
      <div className="flex gap-3"><Bell /><div className="min-w-0 flex-1">
        <p className="mb-3 text-[14.5px]">Here&rsquo;s your Friday. Swap any stop.</p>
        <div className="rounded-[18px] border border-[#ebedef] p-4">
          <div className="flex items-baseline justify-between"><p className="text-[16px] font-medium">Friday night</p><p className={`text-[13px] ${each > 80 ? "text-[#c0392b]" : "text-[#6b6b6b]"}`}>${each} each · {each > 80 ? "over" : "under"} $80</p></div>
          <div className="mt-3 space-y-2">
            {stops.map((id, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="w-16 text-[12.5px] tabular-nums text-[#6b6b6b]">{TIME[id]}</span>
                <span className="size-12 shrink-0 overflow-hidden rounded-[10px]"><Art l={by(id)} small /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{by(id).title}</span><span className="text-[12px] text-[#6b6b6b]">{by(id).merchant} · ${by(id).price}</span></span>
                <select value={id} onChange={(e) => setStops((s) => s.map((x, k) => (k === i ? e.target.value : x)))} className="h-8 rounded-full border border-[#e1e4e6] bg-white px-2 text-[12.5px]">{[id, ...f.alts.filter((a) => !stops.includes(a))].map((a) => <option key={a} value={a}>{a === id ? "Swap" : by(a).merchant}</option>)}</select>
              </div>
            ))}
          </div>
          <button className="mt-4 h-10 w-full rounded-full bg-[#000a14] text-[13.5px] font-medium text-white">Hold both for two</button>
        </div>
      </div></div>
    );
  }
  if (intent === "workout") {
    const rows: [string, string[]][] = [["reformer-9", ["6:15 PM", "7:00 PM", "7:45 PM"]], ["salsa", ["7:00 PM", "8:30 PM"]], ["sauna-social", ["9:00 PM"]]];
    return (
      <div className="flex gap-3"><Bell /><div className="min-w-0 flex-1">
        <p className="mb-3 text-[14.5px]">{f.say} Tap a time to hold it.</p>
        <div className="divide-y divide-[#ebedef] rounded-[18px] border border-[#ebedef]">
          {rows.map(([id, times]) => (
            <div key={id} className="flex items-center gap-3 p-3">
              <span className="size-11 shrink-0 overflow-hidden rounded-[10px]"><Art l={by(id)} small /></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-medium">{by(id).merchant}</span><span className="text-[12px] text-[#6b6b6b]">{milesOf(by(id))} mi · {pts(by(id))}</span></span>
              <span className="flex gap-1.5">{times.map((t) => { const k = `${id}-${t}`; return <button key={k} onClick={() => setSlot(slot === k ? null : k)} className={`h-8 rounded-[8px] px-2.5 text-[12.5px] font-medium tabular-nums transition-colors ${slot === k ? "bg-[#000a14] text-white" : "bg-[#f3f4f5] hover:bg-[#e6e8eb]"}`}>{t}</button>; })}</span>
            </div>
          ))}
        </div>
        {slot && <p className="mt-2 text-[12.5px] text-[#6b6b6b]">Held · not paid yet. Review it before you pay.</p>}
      </div></div>
    );
  }
  const used = pick.reduce((s, id) => s + pointsFor(by(id).price), 0);
  return (
    <div className="flex gap-3"><Bell /><div className="min-w-0 flex-1">
      <p className="mb-3 text-[14.5px]">Fill your weekend with points. Tap to add or remove.</p>
      <div className="rounded-[18px] border border-[#ebedef] p-4">
        <PointsMeter total={12000} used={used} />
        <div className="mt-4 grid grid-cols-4 gap-2">
          {f.ids.map((id) => { const on = pick.includes(id); return (
            <button key={id} onClick={() => setPick((p) => (on ? p.filter((x) => x !== id) : [...p, id]))} className="text-left">
              <span className={`relative block aspect-square overflow-hidden rounded-[12px] ring-2 transition ${on ? "ring-[#99d5ff]" : "ring-transparent opacity-60"}`}><Art l={by(id)} small />{on && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-[5px] bg-[#99d5ff] text-[11px]">✓</span>}</span>
              <span className="mt-1.5 block truncate text-[12.5px] font-medium">{by(id).merchant}</span><span className="text-[11.5px] text-[#6b6b6b]">{pts(by(id))}</span>
            </button>); })}
        </div>
        <button disabled={used > 12000 || !pick.length} className="mt-4 h-10 w-full rounded-full bg-[#000a14] text-[13.5px] font-medium text-white disabled:opacity-30">Hold {pick.length} with points</button>
      </div>
    </div></div>
  );
}

/* ---------- Direction C · Canvas: chat stays short, a side canvas holds the generated UI ---------- */
function Canvas({ intent }: { intent: Intent }) {
  const f = FOUND[intent];
  const [focus, setFocus] = useState(f.ids[0]);
  const [sort, setSort] = useState<"Closest" | "Cheapest">("Closest");
  const list = [...f.ids].sort((a, b) => (sort === "Closest" ? milesOf(by(a)) - milesOf(by(b)) : by(a).price - by(b).price));
  return (
    <div className="grid grid-cols-[1fr_1.35fr] gap-4">
      <div className="flex gap-3"><Bell /><div className="space-y-2"><p className="text-[14.5px]">{f.say}</p><p className="text-[12.5px] text-[#6b6b6b]">Opened on the right. Tap a pin or a row.</p></div></div>
      <div className="flex flex-col gap-3 rounded-[18px] bg-[#f6f7f8] p-3">
        <div className="flex items-center justify-between"><p className="text-[13px] font-medium">{intent === "date" ? "Friday route" : intent === "workout" ? "Tonight near home" : "Spend 12,000 pts"}</p><div className="flex gap-1">{(["Closest", "Cheapest"] as const).map((s) => <Pill key={s} on={sort === s} onClick={() => setSort(s)}>{s}</Pill>)}</div></div>
        <div className="h-[180px]"><MiniMap ids={f.ids} focus={focus} onPin={setFocus} route={intent === "date"} /></div>
        <div className="space-y-1.5">
          {list.map((id) => (
            <button key={id} onClick={() => setFocus(id)} className={`flex w-full items-center gap-3 rounded-[12px] p-2 text-left transition-colors ${focus === id ? "bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)]" : "hover:bg-white/60"}`}>
              <span className="grid size-6 place-items-center rounded-[6px] bg-[#99d5ff] text-[11px] font-semibold">{f.ids.indexOf(id) + 1}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{by(id).title}</span>
              <span className="text-[12px] text-[#6b6b6b]">{milesOf(by(id))} mi</span><Pts l={by(id)} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- Direction D · Tailored controls first: the concierge builds a mini form for this request ---------- */
function AskFirst({ intent }: { intent: Intent }) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(1);
  const Q: Record<Intent, [string, string[]][]> = {
    date: [["Vibe", ["Low-key", "Hands-on", "Dressed up"]], ["Stops", ["One", "Two", "Make it a night"]]],
    workout: [["Intensity", ["Easy", "Steady", "Hard"]], ["When", ["Before 7", "7 to 9", "After 9"]]],
    points: [["Spend it on", ["One big night", "A few small ones"]], ["Keep some", ["Use it all", "Save 3,000"]]],
  };
  const order = intent === "date" ? (a === 2 ? ["supper-club", "late-set"] : a === 1 ? ["wheel-101", "late-set"] : ["open-mic", "late-set"]).slice(0, b === 0 ? 1 : 2)
    : intent === "workout" ? (a === 0 ? ["sauna-social", "salsa"] : a === 1 ? ["salsa", "reformer-9"] : ["reformer-9", "salsa"])
    : a === 0 ? ["tuft-rug"] : b === 1 ? ["sauna-social", "salsa"] : ["sauna-social", "ramen-class", "salsa"];
  return (
    <div className="flex gap-3"><Bell /><div className="min-w-0 flex-1 space-y-3">
      <p className="text-[14.5px]">Two quick taps and I&rsquo;ll narrow it down.</p>
      <div className="space-y-2.5 rounded-[18px] border border-[#ebedef] p-4">
        {Q[intent].map(([label, opts], qi) => (
          <div key={label} className="flex items-center gap-3"><span className="w-20 text-[12.5px] text-[#6b6b6b]">{label}</span><div className="flex gap-1">{opts.map((o, oi) => <Pill key={o} on={(qi ? b : a) === oi} onClick={() => (qi ? setB(oi) : setA(oi))}>{o}</Pill>)}</div></div>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5">{order.map((id) => <SeatCard key={id} l={by(id)} />)}</div>
      {intent === "points" && <PointsMeter total={12000} used={order.reduce((s, id) => s + pointsFor(by(id).price), 0)} />}
    </div></div>
  );
}

const DIRECTIONS = [
  { key: "A", name: "Block stack", gist: "The answer is a stack of standard blocks in the thread: text, a plan line or meter, cards, quick replies.", pro: "Familiar and fast. Every answer looks related.", con: "Least tailored. Long answers get tall.", C: BlockStack },
  { key: "B", name: "One tailored widget", gist: "The concierge picks one component shaped to the request: a timeline for a date, a time grid for classes, a points budget.", pro: "Feels made for the question. One thing to act on.", con: "Needs more components. Harder to keep consistent.", C: Tailored },
  { key: "C", name: "Side canvas", gist: "Chat stays short. A canvas beside it holds a map and list that reshape for each request.", pro: "Room for maps and comparing. Chat stays readable.", con: "Two places to look. Weak on small screens.", C: Canvas },
  { key: "D", name: "Controls first", gist: "The concierge builds a tiny form for this request (vibe, stops, intensity), then results update as you tap.", pro: "Steering is the whole point. No typing at all.", con: "One extra step before seeing seats.", C: AskFirst },
] as const;

const SPECS: Record<string, Record<Intent, object>> = {
  A: { date: { blocks: ["text", { plan: ["wheel-101", "late-set"], total: "$60 each" }, { cards: ["wheel-101", "late-set"] }, { replies: 3 }] }, workout: { blocks: ["text", { cards: ["reformer-9", "salsa", "sauna-social"] }, { replies: 3 }] }, points: { blocks: ["text", { meter: 12000 }, { cards: 4, selectable: true }, { replies: 3 }] } },
  B: { date: { widget: "timeline", stops: ["wheel-101", "late-set"], swap: ["supper-club", "open-mic", "salsa"], budget: 80, action: "Hold both for two" }, workout: { widget: "time-grid", rows: 3, action: "tap a time to hold" }, points: { widget: "points-budget", total: 12000, items: 4, action: "Hold with points" } },
  C: { date: { chat: "short", canvas: { title: "Friday route", map: { route: true }, list: 2, sort: ["Closest", "Cheapest"] } }, workout: { chat: "short", canvas: { title: "Tonight near home", map: true, list: 3 } }, points: { chat: "short", canvas: { title: "Spend 12,000 pts", map: true, list: 4 } } },
  D: { date: { controls: [{ Vibe: 3 }, { Stops: 3 }], then: { cards: "live" } }, workout: { controls: [{ Intensity: 3 }, { When: 3 }], then: { cards: "live" } }, points: { controls: [{ "Spend it on": 2 }, { "Keep some": 2 }], then: { cards: "live", meter: true } } },
};

export default function GenUI() {
  const [intent, setIntent] = useState<Intent>("date");
  const [spec, setSpec] = useState(false);
  return (
    <div className="min-h-screen bg-white pb-24 text-[#000a14]">
      <header className="flex items-center justify-between px-8 py-6"><Link href="/desktop"><Wordmark /></Link><span className="text-[13px] text-[#6b6b6b]">Exploration · Generative UI</span></header>
      <main className="mx-auto max-w-[1180px] px-8">
        <h1 className="text-[34px] font-medium tracking-[-0.02em]">Generative UI for the concierge</h1>
        <p className="mt-2 max-w-[680px] text-[15px] text-[#6b6b6b]">The concierge has a fixed set of components. For each request it writes a small spec saying which ones to show and with what, and the app draws it. Four directions, same three requests.</p>
        <div className="sticky top-0 z-10 -mx-8 mt-6 flex items-center gap-2 bg-white/90 px-8 py-3 backdrop-blur">
          <span className="mr-1 text-[13px] text-[#6b6b6b]">Request</span>
          {(Object.keys(ASKS) as Intent[]).map((k) => <Pill key={k} on={intent === k} onClick={() => setIntent(k)}>{ASKS[k]}</Pill>)}
          <label className="ml-auto flex items-center gap-2 text-[13px]"><input type="checkbox" checked={spec} onChange={(e) => setSpec(e.target.checked)} className="accent-[#000a14]" />Show spec</label>
        </div>
        <div className="mt-4 space-y-6">
          {DIRECTIONS.map((d) => (
            <section key={d.key} className="grid grid-cols-[260px_1fr] gap-6 rounded-[24px] border border-[#ebedef] p-6">
              <div>
                <p className="text-[12px] font-medium text-[#989898]">Direction {d.key}</p>
                <p className="mt-1 text-[19px] font-medium">{d.name}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-[#4a4d50]">{d.gist}</p>
                <p className="mt-3 text-[12.5px] leading-relaxed"><span className="font-medium">Good:</span> <span className="text-[#6b6b6b]">{d.pro}</span></p>
                <p className="mt-1 text-[12.5px] leading-relaxed"><span className="font-medium">Watch out:</span> <span className="text-[#6b6b6b]">{d.con}</span></p>
                {spec && <pre className="mt-4 overflow-x-auto rounded-[12px] bg-[#f6f7f8] p-3 text-[11px] leading-relaxed text-[#4a4d50]">{JSON.stringify(SPECS[d.key]?.[intent], null, 1)}</pre>}
              </div>
              <div className="space-y-4"><You>{ASKS[intent]}</You><d.C key={intent} intent={intent} /></div>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
