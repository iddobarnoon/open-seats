"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Chips, Countdown, L, Serif, TimeBtn, Why, price } from "@/components/directions/Kit";
import { LISTINGS, pointsFor } from "@/lib/listings";
import { Composer, Icon, RoundBtn, Wordmark, type Ctx } from "@/components/desktop/Shell";
import { Art } from "@/components/SeatCard";
import { useCountdown } from "@/components/concierge/Replies";
import type { Listing } from "@/lib/listings";

/* Desktop · Concierge chat, from Kaya's Figma frame "Current Chat" (9:2): history sidebar, 760px thread, the black
   user bubble with its 6px corner, feedback row, and the floating composer. "Current" replays today's Bilt answer
   (the Figma's text reply); "Proposed" is Open Seats: a prefilled ask you can edit (direction B), then cards that
   carry their own actions (direction A). Tap a time and the card becomes the hold; a bar keeps it above the composer. */

type Kind = "date" | "fitness" | "tonight" | "cash" | "rentday" | "newhere" | "rule" | "refine" | "other" | "about" | "similar" | "watch" | "hold";
type Turn = { you: string; kind: Kind; ctx?: string };
type Held = { turn: number; id: string; slot: string } | null;

const route = (q: string): Kind => {
  const s = q.toLowerCase();
  if (/bilt cash|expir/.test(s)) return "cash";
  if (/rent day/.test(s)) return "rentday";
  if (/new here|just moved|new to|moved in/.test(s)) return "newhere";
  if (/hold it for me|book it for me|for me if|auto.?book|i'?m free|rule/.test(s)) return "rule";
  if (/date|boyfriend|girlfriend|partner|experience|comedy|show/.test(s)) return "date";
  if (/pilates|fitness|class|soulcycle|workout|yoga|spin/.test(s)) return "fitness";
  if (/tonight|last.?minute|open/.test(s)) return "tonight";
  if (/walgreens|rent|pay/.test(s)) return "other";
  return "refine";
};
const STARTER: Record<string, string> = {
  date: "Date night ideas this week",
  fitness: "Book a SoulCycle class",
  tonight: "Any last-minute seats tonight near me?",
  rule: "Watch for a pottery class Thursday night",
  cash: "Use my Bilt Cash before it expires",
  rentday: "What are my Rent Day picks?",
  newhere: "New here. What should I try?",
};

const SETS: Record<"date" | "fitness" | "tonight" | "cash" | "rentday" | "newhere", { intro: React.ReactNode; ask: string[]; picks: { id: string; tag: string; slots: string[]; line: string; why: string }[]; refine: string[] }> = {
  date: {
    intro: <><b className="font-medium">Three date-night picks near home, all with seats open this week.</b> My pick is the late set at Third Rail: live music, standing room, easy to talk after.</>,
    ask: ["Near home", "Date night", "2 seats", "This week"],
    picks: [
      { id: "late-set", tag: "My pick", slots: ["9:30 PM"], line: "A guitar-led trio playing two sets of new material", why: "You said date night with your boyfriend, and you've booked live music twice." },
      { id: "wheel-101", tag: "Do something together", slots: ["7:30 PM"], line: "Two hours at the wheel, clay and firing included", why: "Hands-on classes are popular for date nights. 40% off tonight." },
      { id: "supper-club", tag: "Best deal", slots: ["Tomorrow 7 PM"], line: "Seven courses at one long table with twenty strangers", why: "You asked for this week. This one is $32 off per seat." },
    ],
    refine: ["Cheaper", "Tonight only", "Closer to home", "Something active"],
  },
  fitness: {
    intro: <><b className="font-medium">SoulCycle is full tonight, but 3 classes near home just opened.</b> Still Point is the closest.</>,
    ask: ["Near home", "Fitness", "1 seat", "Tonight"],
    picks: [
      { id: "reformer-9", tag: "Closest to home", slots: ["7:00 PM", "7:45 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "You asked for a class tonight. Still Point is 9 minutes from home." },
      { id: "wheel-101", tag: "Best deal", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "You held two pottery classes this month. 40% off." },
      { id: "sauna-social", tag: "Later tonight", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
    ],
    refine: ["Earlier", "Cycling only", "Under $30", "+1 friend"],
  },
  tonight: {
    intro: <><b className="font-medium">3 seats opened near home in the last hour.</b> All start tonight. Tap a time to hold one; nothing is charged until you pay.</>,
    ask: ["Near home", "Anything", "1 seat", "Tonight"],
    picks: [
      { id: "reformer-9", tag: "Starts soonest", slots: ["7:00 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "It's the soonest open seat near home." },
      { id: "wheel-101", tag: "Best deal", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "40% off, released 14 minutes ago." },
      { id: "sauna-social", tag: "Later tonight", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
    ],
    refine: ["Cheaper", "Later", "Closer", "+1 friend"],
  },
  /* Triggers Bilt already owns (Dec 12 loop): expiring Bilt Cash, Rent Day, moving in. */
  cash: {
    intro: <><b className="font-medium">$40 of your Bilt Cash expires Jan 2.</b> These three seats near home are fully covered by it, so they cost you nothing out of pocket.</>,
    ask: ["Near home", "Covered by Bilt Cash", "1 seat", "This week"],
    picks: [
      { id: "reformer-9", tag: "Fully covered", slots: ["7:00 PM"], line: "A 50-minute reformer class, grip socks on the house", why: "$22, covered by the Bilt Cash that expires Jan 2." },
      { id: "late-set", tag: "Fully covered", slots: ["9:30 PM"], line: "A guitar-led trio playing two sets of new material", why: "$18. You’ve booked live music twice." },
      { id: "salsa", tag: "Covered for 2", slots: ["Sat 7 PM"], line: "Salsa basics, partner optional", why: "$15 a seat, so 2 seats still fit in $40." },
    ],
    refine: ["Use it all", "Tonight only", "Something active"],
  },
  rentday: {
    intro: <><b className="font-medium">Happy Rent Day. Your rent is paid.</b> Here are this month’s picks near home, plus seats that opened this morning.</>,
    ask: ["Near home", "Rent Day picks", "1 seat", "This month"],
    picks: [
      { id: "wheel-101", tag: "Rent Day pick", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "Opened this morning. You held pottery twice this month." },
      { id: "supper-club", tag: "Member favorite", slots: ["Tomorrow 7 PM"], line: "Seven courses at one long table with twenty strangers", why: "Popular with members in your building." },
      { id: "sauna-social", tag: "Wind down", slots: ["9:00 PM"], line: "Rounds between the sauna and the plunge, tea after", why: "You saved Bathhouse Row last month." },
    ],
    refine: ["Tonight only", "Free with points", "Something active"],
  },
  newhere: {
    intro: <><b className="font-medium">Welcome to Chowning Place.</b> A starter set: three places your new neighbors go most, each with a seat open this week.</>,
    ask: ["Near your new home", "Starter set", "1 seat", "This week"],
    picks: [
      { id: "ramen-class", tag: "Neighbors love it", slots: ["Sat 2 PM"], line: "Hand-pulled noodles, then you eat what you made", why: "One of the most-booked classes by members nearby." },
      { id: "book-talk", tag: "Free", slots: ["Tonight 7 PM"], line: "An hour of stories about the city at night, Q&A after", why: "An easy first night out, two blocks away." },
      { id: "wheel-101", tag: "Bilt partner", slots: ["7:30 PM"], line: "Two hours at the wheel with a teacher beside you", why: "A studio a lot of your building already follows." },
    ],
    refine: ["Something social", "Something active", "Tonight only"],
  },
};

const when = (l: Listing) => (l.startsIn < 12 ? "Tonight" : l.startsIn < 36 ? "Tomorrow" : "This week");

function Urgency({ l }: { l: Listing }) {
  const left = useCountdown(l.startsIn);
  const h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60);
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium text-gold">
      <span className="size-1.5 rounded-full bg-gold" />Starts in {h}h {String(m).padStart(2, "0")}m{l.seats ? ` · ${l.seats} left` : ""}
    </span>
  );
}

function BellBtn({ onClick, on }: { onClick: () => void; on?: boolean }) {
  return (
    <button onClick={onClick} aria-label="Ask the concierge about this" title="Ask the concierge about this" className={`grid size-10 shrink-0 place-items-center rounded-full transition-colors ${on ? "bg-[#99d5ff]" : "bg-[#f0f0f0] hover:bg-[#e6e6e6]"}`}>
      <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="currentColor"><path d="M10 4.5a6 6 0 0 0-6 6V13h12v-2.5a6 6 0 0 0-6-6ZM3 14h14v1.5H3zM9 3h2v1.5H9z" /></svg>
    </button>
  );
}

/* Seat card, one hierarchy for every card (Kaya, Dec 12: "fix the ui and the heiarchy and the layout"): photo with at
   most two small tags, then title, where and when, one line of flavor, and a footer pinned to the bottom so price,
   time and actions line up across the row. The urgency line only shows when the seat really is tonight. */
function Card({ p, held, onHold, onCancel, onAsk, asking, onReview }: { p: (typeof SETS)["date"]["picks"][number]; held: string | null; onHold: (s: string) => void; onCancel: () => void; onAsk: () => void; asking: boolean; onReview: () => void }) {
  const l = L(p.id);
  const [pass, setPass] = useState<string | null>(null);
  const [watching, setWatching] = useState(false);
  const tonight = l.startsIn < 12;
  if (pass && pass !== "asking")
    return (
      <article className="flex h-full flex-col justify-center gap-2 rounded-[16px] border border-dashed border-[#e1e3e4] p-5 text-[13.5px] text-[#6b6b6b]">
        <span>Got it: {pass.toLowerCase()}. I&rsquo;ll show fewer like {l.merchant}.</span>
        <button onClick={() => setPass(null)} className="self-start text-[13px] font-medium text-[#000a14] underline underline-offset-4">Undo</button>
      </article>
    );
  return (
    <article className={`flex h-full flex-col overflow-hidden rounded-[16px] border bg-white ${held ? "border-[#000a14]" : "border-[#e1e3e4]"}`}>
      <div className="relative h-[128px] shrink-0">
        <Art l={l} />
        <div className="absolute inset-x-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-gold">{p.tag}</span>
          {p.id === "wheel-101" && <span title="Members nearby saw this 20 minutes before everyone else" className="rounded-full bg-[#99d5ff] px-2.5 py-1 text-[11.5px] font-medium text-[#000a14]">Neighbors first</span>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 text-[16px] font-medium leading-[1.25]">{l.title}</h3>
        <p className="mt-1 truncate text-[12.5px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood} · {when(l)}</p>
        {!held && p.line !== l.title && <p className="mt-2.5 line-clamp-2 font-serif text-[14px] italic leading-snug text-[#000a14]">{p.line}</p>}
        <div className="mt-auto flex flex-col gap-3 pt-4">
          {held ? (
            <>
              <div className="rounded-[12px] bg-[#f8f8f8] p-3 text-[13px]">
                <div className="font-medium text-good">Held · not paid yet</div>
                <div className="text-[#6b6b6b]">{held} · 2 seats · <Countdown minutes={10} /> left</div>
              </div>
              <TimeBtn onClick={onReview}>Review held order</TimeBtn>
              <button onClick={onCancel} className="self-center text-[12.5px] text-[#6b6b6b] underline underline-offset-4">Cancel hold</button>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-1">
                {tonight ? <Urgency l={l} /> : l.seats ? <span className="text-[12.5px] text-[#6b6b6b]">{l.seats} seats left</span> : null}
                <p className="whitespace-nowrap text-[15px] font-medium">{l.price === 0 ? "Free" : <>{pointsFor(l.price).toLocaleString()} pts <span className="font-normal text-[#6b6b6b]">or ${l.price}</span></>}</p>
              </div>
              <div className="flex items-center gap-2"><BellBtn onClick={onAsk} on={asking} />{p.slots.map((s) => <TimeBtn key={s} onClick={() => onHold(s)}>{s}</TimeBtn>)}</div>
              {pass === "asking" ? (
                <div className="flex flex-col gap-1.5"><span className="text-[12.5px] text-[#6b6b6b]">What&rsquo;s off?</span><Chips options={["Too far", "Too pricey", "Wrong time", "Not my thing"]} onPick={setPass} /></div>
              ) : (
                <div className="flex items-start justify-between gap-2 border-t border-[#f0f0f0] pt-3 [&_button]:whitespace-nowrap">
                  <Why text={p.why} />
                  <span className="flex-1" />
                  <button onClick={() => setWatching(!watching)} aria-pressed={watching} title={watching ? `Watching ${l.merchant}. Tap to stop.` : `Tell me when ${l.merchant} opens seats`} className={`flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors ${watching ? "bg-[#e8f5ee] text-good" : "text-[#6b6b6b] hover:bg-[#f0f0f0] hover:text-[#000a14]"}`}>{watching ? "✓ Watching" : "+ Watch"}</button>
                  <button onClick={() => setPass("asking")} aria-label="Not for me" title="Not for me" className="grid size-7 shrink-0 place-items-center rounded-full text-[#6b6b6b] hover:bg-[#f0f0f0] hover:text-[#000a14]"><Icon name="thumbDown" size={15} /></button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function AskSummary({ items }: { items: string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [vals, setVals] = useState(items);
  const OPTS: string[][] = [["Near home", "Near me now", "Near work"], ["Date night", "Fitness", "Make something", "Anything"], ["1 seat", "2 seats", "4 seats"], ["Tonight", "Tomorrow", "This week"]];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
        <span className="pr-1 text-[#6b6b6b]">Looking for</span>
        {vals.map((v, i) => (
          <button key={i} onClick={() => setOpen(open === i ? null : i)} className={`h-8 rounded-full border px-3 font-medium transition-colors ${open === i ? "border-transparent bg-[#e6e8eb] text-[#000a14]" : "border-[#e1e4e6] bg-white text-[#000a14] hover:border-[#b3b7bb]"}`}>{v} <span className="opacity-50">▾</span></button>
        ))}
      </div>
      {open !== null && <Chips options={OPTS[open]} picked={[vals[open]]} onPick={(o) => { setVals((v) => v.map((x, j) => (j === open ? o : x))); setOpen(null); }} />}
    </div>
  );
}

/* Thumbs on each reply are live (Kaya, Dec 12: "this should be clickable"). Up = more like this. Down asks one quick
   why, same reasons as "Not for me" on a card, then folds to a thank-you. Tap again to undo. */
const FEEDBACK_WHY = ["Not my thing", "Too pricey", "Wrong time", "Too far"];
function Feedback() {
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const btn = (v: "up" | "down", label: string) => (
    <button onClick={() => { setVote(vote === v ? null : v); setWhy(null); }} aria-label={label} aria-pressed={vote === v}
      className={`grid size-7 place-items-center rounded-full transition-colors ${vote === v ? (v === "up" ? "bg-[#e8f5ee] text-[#1f8a4c]" : "bg-[#fdecec] text-[#c2413a]") : "hover:bg-[#f0f0f0] hover:text-[#000a14]"}`}>
      <Icon name={v === "up" ? "thumbUp" : "thumbDown"} size={16} />
    </button>
  );
  return (
    <div className="flex flex-col gap-2 text-[#696b6d]">
      <div className="flex items-center gap-1">
        {btn("up", "Good suggestions")}{btn("down", "Not helpful")}
        <span className="ml-1.5 text-[11px]">{vote === "up" ? "Thanks. I’ll find more like this." : vote === "down" && why ? `Got it. Fewer “${why.toLowerCase()}” picks.` : "Now"}</span>
      </div>
      {vote === "down" && !why && (
        <div className="os-rise flex flex-wrap items-center gap-2">
          <span className="text-[12.5px]">What was off?</span>
          {FEEDBACK_WHY.map((r) => (
            <button key={r} onClick={() => setWhy(r)} className="h-8 rounded-full border border-[#e1e4e6] bg-white px-3 text-[13px] font-medium text-[#000a14] hover:border-[#b3b7bb]">{r}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Refine({ onDone }: { onDone: (q: string) => void }) {
  const [what, setWhat] = useState<string[]>(["Anything"]);
  const [time, setTime] = useState("Tonight");
  return (
    <div className="flex max-w-[520px] flex-col gap-4 rounded-[16px] border border-[#e1e3e4] p-4">
      <div><p className="pb-2 text-[13px] font-medium">What are you in the mood for?</p>
        <Chips multi options={["Fitness", "Make something", "Live music", "Comedy", "Wellness", "Anything"]} picked={what} onPick={(o) => setWhat((w) => (o === "Anything" ? ["Anything"] : w.includes(o) ? w.filter((x) => x !== o) : [...w.filter((x) => x !== "Anything"), o]))} /></div>
      <div><p className="pb-2 text-[13px] font-medium">When?</p><Chips options={["Tonight", "Tomorrow", "This weekend"]} picked={[time]} onPick={setTime} /></div>
      <button onClick={() => onDone(what.includes("Fitness") ? "fitness" : what.some((w) => ["Live music", "Comedy"].includes(w)) ? "date" : "tonight")} className="h-11 rounded-full bg-[#000a14] text-[14px] font-medium text-white">Show {what.includes("Anything") ? 9 : what.length * 2 + 1} options</button>
    </div>
  );
}

const SLOT_OF = (id: string) => Object.values(SETS).flatMap((x) => x.picks).find((p) => p.id === id)?.slots[0] ?? "7:00 PM";
const CTX_SUGGEST = ["Hold 2 seats", "Anything similar but cheaper?", "Watch for this next week", "What's it like?"];

function CtxAnswer({ t }: { t: Turn }) {
  const l = L(t.ctx as string);
  if (t.kind === "hold") return <p className="text-[15px] leading-[22px]"><b className="font-medium">Held 2 seats at {l.merchant}, {SLOT_OF(l.id)}.</b> Nothing is charged until you pay. Your hold is pinned above the composer.</p>;
  if (t.kind === "watch")
    return (
      <div className="flex max-w-[560px] flex-col gap-2 rounded-[16px] border border-[#e1e3e4] p-4">
        <span className="text-[12px] font-medium text-good">Watching</span>
        <p className="text-[16px] leading-[1.6]">Tell me when <u className="underline-offset-4">{l.category.toLowerCase()} at {l.merchant}</u> opens <u className="underline-offset-4">next week</u> for <u className="underline-offset-4">2 seats</u> under <u className="underline-offset-4">${l.regular ?? l.price}</u>.</p>
        <Why text={`You asked me to watch ${l.merchant} from this card. Tap any underlined word to change it.`} />
      </div>
    );
  if (t.kind === "similar") {
    const alts = ["open-mic", "book-talk", "salsa"].filter((id) => id !== l.id).slice(0, 2).map(L);
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] leading-[22px]">Two cheaper picks like <b className="font-medium">{l.title}</b>, both near home:</p>
        {alts.map((a) => (
          <div key={a.id} className="flex max-w-[560px] items-center gap-3 rounded-[16px] border border-[#e1e3e4] p-3">
            <span className="size-14 shrink-0 overflow-hidden rounded-[12px]"><Art l={a} small /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{a.title}</span><span className="text-[12.5px] text-[#6b6b6b]">{a.merchant} · {a.neighborhood} · {price(a)}</span></span>
            <button className="h-10 rounded-full bg-[#000a14] px-5 text-[14px] font-medium text-white">Hold</button>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex max-w-[560px] flex-col gap-2">
      <Serif>{l.description}</Serif>
      <p className="text-[15px] leading-[22px]">It&rsquo;s at {l.merchant} in {l.neighborhood}. {l.seats ? `${l.seats} seats left. ` : ""}Want me to hold one, or find something similar?</p>
    </div>
  );
}

/* Hold rules (Kaya's brainstorm doc: "I am free Thursday night this week and want to do something artsy. If a pottery
   or tufting event on Open Seats is available, book it for me as long as it's between 5-9"). Kaya, Dec 12: "not fully
   automonous boking should be allowed". So the agent only watches and holds; the member always taps to pay and book.
   "Simulate a match" stands in for a real release. */
/* Watch, created the ChatGPT way (Kaya, Dec 12): the ask creates the watch right away and the chat confirms it with a
   small pill, like a ChatGPT task pill. Only what the member said is used; the rest are safe defaults (near home, 1 seat,
   no price limit). One question follows, the consent one: hold a seat, or just tell me (default until answered).
   Edit on the pill opens the full sentence. The match comes back later in the same thread and quotes the watch. */
function RuleAnswer() {
  const ROWS: [string, string[]][] = [
    ["Look for", ["pottery", "pottery or tufting", "anything artsy"]],
    ["When", ["Thursday night", "any weeknight after 6", "Thursday or Friday"]],
    ["Where", ["near home", "near me now", "near work"]],
    ["Up to", ["no price limit", "$50 a seat", "$70 a seat"]],
    ["Seats", ["1 seat", "2 seats"]],
    ["If one opens", ["just tell me", "hold it 30 min"]],
    ["Stop", ["once I book", "after this Thursday", "never"]],
  ];
  const [vals, setVals] = useState(ROWS.map(([, o]) => o[0]));
  const [answer, setAnswer] = useState<"hold" | "tell" | null>(null);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [status, setStatus] = useState<"watching" | "paused" | "deleted">("watching");
  const [match, setMatch] = useState<"none" | "found" | "held" | "booked" | "skipped">("none");
  const hold = vals[5].startsWith("hold");
  const seats = vals[4].startsWith("2") ? 2 : 1;
  const cap = vals[3].match(/\$(\d+)/)?.[1];
  const l = L("wheel-101");
  const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const pick = (h: boolean) => { setAnswer(h ? "hold" : "tell"); setVals((v) => v.map((x, j) => (j === 5 ? (h ? "hold it 30 min" : "just tell me") : x))); };
  const T = (i: number, after = "") => (
    <span className="whitespace-nowrap"><button onClick={() => setOpen(open === i ? null : i)} aria-label={`${ROWS[i][0]}: ${vals[i]}`} className={`rounded-[4px] font-medium underline decoration-2 underline-offset-[6px] outline-none transition-colors focus:outline-none ${open === i ? "bg-[#e6f4ff] text-[#0c447c] decoration-[#0c447c]" : "text-[#0c447c] decoration-[#99d5ff] hover:decoration-[#0c447c]"}`}>{vals[i]}</button>{after}</span>
  );
  const eye = <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" /><circle cx="8" cy="8" r="2" /></svg>;

  if (status === "deleted") return <p className="text-[15px] leading-[22px] text-[#6b6b6b]">Watch deleted. Ask me anytime to start a new one.</p>;
  return (
    <div className="flex max-w-[600px] flex-col gap-3">
      <p className="text-[15px] leading-[22px]">Done. I&rsquo;m watching for {vals[0]} classes {vals[1]} {vals[2]}. I&rsquo;ll message you the moment a seat opens.</p>

      {/* The pill keeps its shape; details slide open below it (Kaya, Dec 12: the expand "feels choppy"). */}
      <div className="flex flex-col">
        <div className="flex items-center gap-2.5 self-start rounded-full border border-[#e1e3e4] bg-white py-1.5 pl-3.5 pr-1.5">
          <span className="text-[#6b6b6b]">{eye}</span>
          <span className="text-[14px] font-medium">{cap1(vals[0])} · {cap1(vals[1])}</span>
          <span className={`flex items-center gap-1.5 text-[12.5px] ${status === "watching" ? "text-good" : "text-[#8f9294]"}`}><span className={`size-1.5 rounded-full ${status === "watching" ? "bg-good" : "bg-[#b3b7bb]"}`} />{status === "watching" ? "Watching" : "Paused"}</span>
          <button onClick={() => { setEditing(!editing); setOpen(null); }} aria-expanded={editing} className={`ml-1 h-8 w-[60px] rounded-full border text-[13px] font-medium outline-none transition-colors focus:outline-none ${editing ? "border-transparent bg-[#e6e8eb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>{editing ? "Done" : "Edit"}</button>
        </div>
        <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${editing ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`} inert={!editing}>
          <div className="min-h-0 overflow-hidden">
          <div className="mt-2 rounded-[16px] border border-[#e1e3e4] bg-white px-4 pb-4 pt-3">
            <p className="text-[16px] leading-[1.9]">Watch for {T(0)} on {T(1)} {T(2, ",")} {T(3)}, for {T(4, ".")} If one opens, {T(5, ".")} Stop {T(6, ".")}</p>
            {open !== null && <div className="mt-2"><Chips options={ROWS[open][1]} picked={[vals[open]]} onPick={(o) => { setVals((v) => v.map((x, j) => (j === open ? o : x))); if (open === 5) setAnswer(o.startsWith("hold") ? "hold" : "tell"); setOpen(null); }} /></div>}
            <div className="mt-3 flex items-center gap-4 border-t border-[#f0f0f0] pt-3 text-[13px]">
              <button onClick={() => setStatus(status === "watching" ? "paused" : "watching")} className="font-medium underline underline-offset-4">{status === "watching" ? "Pause" : "Resume"}</button>
              <button onClick={() => setStatus("deleted")} className="text-[#6b6b6b] underline underline-offset-4">Delete</button>
              <span className="flex-1" />
              <a href="/desktop/concierge" className="text-[#6b6b6b] underline underline-offset-4">All watches</a>
            </div>
          </div>
          </div>
        </div>
      </div>

      {answer === null ? (
        <>
          <p className="mt-1 text-[15px] leading-[22px]">Want me to hold a seat when one opens? You&rsquo;d still approve before paying.</p>
          <Chips options={["Hold it for 30 min", "Just tell me"]} onPick={(o) => pick(o.startsWith("Hold"))} />
        </>
      ) : (
        match === "none" && (
          <p className="text-[14px] text-[#6b6b6b]">
            {hold ? "Got it. I’ll hold it for 30 minutes, nothing charged, and ask before you pay." : "Got it. I’ll just tell you, nothing held."}{" "}
            <button onClick={() => setMatch(hold ? "held" : "found")} className="underline underline-offset-4">Simulate a match</button>
          </p>
        )
      )}

      {match !== "none" && (
        <>
          <div className="os-reveal mt-2 flex items-center gap-3 text-[12px] text-[#8f9294]"><span className="h-px flex-1 bg-[#ebedef]" />Thursday, 6:12 PM<span className="h-px flex-1 bg-[#ebedef]" /></div>
          <p className="os-reveal text-[15px] leading-[22px]">{match === "held" || match === "booked" ? "A seat opened that fits your watch, so I held it like you asked." : "A seat just opened that fits your watch."}</p>
          <div className="os-reveal overflow-hidden rounded-[16px] border border-[#e1e3e4]">
            <div className="flex items-center gap-2 bg-[#f8f8f8] px-4 py-2.5 text-[12.5px] text-[#6b6b6b]">{eye}<span className="truncate">Your watch: {vals[0]}, {vals[1]}, {vals[2]}{cap ? `, up to $${cap}` : ""}</span></div>
            <div className="flex gap-3 p-4">
              <span className="size-16 shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></span>
              <div className="min-w-0 flex-1">
                {match === "held" && <span className="text-[12px] font-medium text-good">Held for you · not paid yet · <Countdown minutes={30} /> left</span>}
                {match === "found" && <span className="text-[12px] font-medium text-gold">Just opened · not held</span>}
                {match === "booked" && <span className="text-[12px] font-medium text-good">Booked · you approved it</span>}
                {match === "skipped" && <span className="text-[12px] font-medium text-[#6b6b6b]">Passed · nothing charged</span>}
                <p className="mt-0.5 text-[16px] font-medium leading-snug">{l.title} · Thu 7:30 PM</p>
                <p className="mt-0.5 text-[13px] text-[#6b6b6b]">{l.merchant.replace(/\.$/, "")} · {seats} {seats === 1 ? "seat" : "seats"} · ${l.price * seats}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-3 text-[12.5px] text-[#4a4f55]">
              {["Pottery", "Thursday night", cap1(vals[2]), cap ? `$${l.price} a seat, under $${cap}` : `$${l.price} a seat`].map((t) => <span key={t} className="flex items-center gap-1"><span className="text-good">✓</span>{t}</span>)}
            </div>
            {(match === "found" || match === "held") && (
              <div className="flex gap-2 border-t border-[#f0f0f0] p-4">
                {match === "found" ? <><TimeBtn onClick={() => setMatch("held")}>Hold it</TimeBtn><TimeBtn ghost onClick={() => setMatch("skipped")}>Pass</TimeBtn></> : <><TimeBtn onClick={() => setMatch("booked")}>Pay ${l.price * seats} with Bilt Cash</TimeBtn><TimeBtn ghost onClick={() => setMatch("skipped")}>Skip</TimeBtn></>}
              </div>
            )}
            {match === "booked" && <p className="border-t border-[#f0f0f0] px-4 py-3 text-[13px] text-[#6b6b6b]">{vals[6] === "once I book" ? "Your watch is done." : "Your watch keeps going."} See it in <a href="/desktop/concierge" className="font-medium text-[#000a14] underline underline-offset-4">Your concierge</a>.</p>}
            {match === "skipped" && <p className="border-t border-[#f0f0f0] px-4 py-3 text-[13px] text-[#6b6b6b]">The seat goes to the next neighbor. Your watch keeps going.</p>}
          </div>
        </>
      )}
    </div>
  );
}

/* Review held order with rewards up front (brainstorm doc: "Pay with $30 Bilt Cash · you have $84 · $40 expires in 3
   weeks"). Payment and booking are shown as two separate steps. Balances are sample data. */
function Checkout({ id, slot, onClose, onDone }: { id: string; slot: string; onClose: () => void; onDone: () => void }) {
  const l = L(id);
  const total = l.price * 2;
  const [pay, setPay] = useState("cash");
  const [stage, setStage] = useState<"review" | "paying" | "booking" | "done">("review");
  const OPTS: [string, string, string, boolean][] = [
    ["cash", "Bilt Cash", total <= 84 ? "You have $84 · $40 expires Jan 2" : "You have $84, not enough for this one", total <= 84],
    ["points", "Points", `${pointsFor(total).toLocaleString()} pts · you have 31,200`, true],
    ["card", "Bilt Card", "Card on file", true],
  ];
  const label = OPTS.find((o) => o[0] === pay)?.[1];
  const go = () => { setStage("paying"); setTimeout(() => setStage("booking"), 900); setTimeout(() => setStage("done"), 1900); };
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/25" onClick={onClose}>
      <div className="w-[440px] rounded-[24px] bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><p className="text-[18px] font-medium">{stage === "done" ? "You're booked" : "Review held order"}</p><button aria-label="Close" onClick={onClose} className="text-[20px] text-[#6b6b6b]">×</button></div>
        <div className="mt-4 flex items-center gap-3 rounded-[16px] bg-[#f8f8f8] p-3">
          <span className="size-14 shrink-0 overflow-hidden rounded-[12px]"><Art l={l} small /></span>
          <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{l.title}</span><span className="text-[12.5px] text-[#6b6b6b]">{l.merchant} · {slot} · 2 seats</span></span>
        </div>
        {stage === "review" ? (
          <>
            <p className="mt-3 text-[12.5px] font-medium text-good">Held · not paid yet · <Countdown minutes={10} /> left</p>
            <p className="mt-5 text-[13px] font-medium">Pay with</p>
            <div className="mt-2 flex flex-col gap-2">
              {OPTS.map(([k, n, sub, ok]) => (
                <button key={k} disabled={!ok} onClick={() => setPay(k)} className={`flex items-center gap-3 rounded-[14px] border p-3 text-left disabled:opacity-40 ${pay === k ? "border-[#000a14]" : "border-[#e1e3e4]"}`}>
                  <span className={`grid size-5 place-items-center rounded-full border-2 ${pay === k ? "border-[#000a14]" : "border-[#c4c7ca]"}`}>{pay === k && <span className="size-2.5 rounded-full bg-[#000a14]" />}</span>
                  <span className="flex-1"><span className="block text-[14px] font-medium">{n}</span><span className="text-[12.5px] text-[#6b6b6b]">{sub}</span></span>
                </button>
              ))}
            </div>
            <div className="mt-5 flex justify-between text-[15px]"><span>Total</span><span className="font-medium">{pay === "points" ? `${pointsFor(total).toLocaleString()} pts` : `$${total.toFixed(2)}`}</span></div>
            <button onClick={go} className="mt-4 h-12 w-full rounded-full bg-[#000a14] text-[15px] font-medium text-white">Pay with {label}</button>
            <p className="mt-2 text-center text-[12px] text-[#6b6b6b]">Paying and booking are separate steps. If the booking fails, you&rsquo;re refunded.</p>
          </>
        ) : (
          <div className="mt-5 flex flex-col gap-2 text-[14px]">
            <span className="flex items-center gap-2">{stage === "paying" ? <span className="os-shimmer font-medium">Paying with {label}</span> : <><span className="text-good">✓</span>Paid with {label}</>}</span>
            {stage !== "paying" && <span className="flex items-center gap-2">{stage === "booking" ? <span className="os-shimmer font-medium">Booking with {l.merchant}</span> : <><span className="text-good">✓</span>Booked with {l.merchant} through Bilt</>}</span>}
            {stage === "done" && <button onClick={onDone} className="mt-4 h-12 w-full rounded-full bg-[#000a14] text-[15px] font-medium text-white">Done</button>}
          </div>
        )}
      </div>
    </div>
  );
}

/* What the concierge says it's doing, per request. Each step shows for a beat, then the answer fades in. */
const STEPS: Record<Kind, string[]> = {
  date: ["Reading your request: date night for 2", "Checking 23 experiences near home", "Pulling live availability from Resy and Mindbody", "Comparing price, points and distance"],
  fitness: ["Checking SoulCycle near home", "SoulCycle is full tonight, searching 14 studios nearby", "Pulling live availability from Mindbody", "Ranking by distance and price"],
  tonight: ["Looking for seats released in the last hour", "Checking 14 studios near home", "Keeping only what starts tonight"],
  cash: ["Checking your Bilt Cash: $84, $40 expiring Jan 2", "Finding seats near home it fully covers"],
  rentday: ["Checking this month’s Rent Day picks", "Adding seats that opened this morning"],
  newhere: ["Reading your new address", "Finding what your new neighbors book most", "Keeping places with a seat open this week"],
  rule: ["Reading your rule: pottery or tufting, Thursday, 5 to 9 PM", "Checking what usually opens on Thursdays near home", "Setting limits for holds"],
  refine: ["Reading your request"],
  other: ["Reading your request"],
  hold: ["Checking the 9:30 PM availability", "Holding 2 seats"],
  similar: ["Finding experiences like this one", "Keeping only cheaper options near home"],
  watch: ["Setting up a watch for this listing"],
  about: ["Reading the listing details"],
};
const SOURCES: Partial<Record<Kind, string[]>> = {
  date: ["Resy", "Mindbody", "Bilt Neighborhood", "Your Bilt profile"],
  fitness: ["Mindbody", "Bilt Fitness", "Your Bilt profile"],
  tonight: ["Bilt Neighborhood", "Mindbody", "Your Bilt profile"],
  similar: ["Bilt Neighborhood"],
  rule: ["Bilt Neighborhood", "Your Bilt profile"],
  cash: ["Your Bilt profile", "Bilt Neighborhood"],
  rentday: ["Bilt Neighborhood", "Your Bilt profile"],
  newhere: ["Bilt Neighborhood", "Your Bilt profile"],
};

/* Sources as small overlapping circles, like ChatGPT's source stack (Kaya, Dec 12: "These can be circle logos instead of
   the name"). Monogram stand-ins with the name on hover; swap in each partner's real logo file when you have it. */
const SRC_STYLE: Record<string, { mark: string; bg: string; fg: string }> = {
  Resy: { mark: "R", bg: "#f0f0f0", fg: "#000a14" },
  Mindbody: { mark: "M", bg: "#f0f0f0", fg: "#000a14" },
  "Bilt Neighborhood": { mark: "B", bg: "#000a14", fg: "#ffffff" },
  "Bilt Fitness": { mark: "B", bg: "#000a14", fg: "#ffffff" },
  "Your Bilt profile": { mark: "you", bg: "#99d5ff", fg: "#000a14" },
};
function SourceDots({ names, size = 22 }: { names: string[]; size?: number }) {
  return (
    <span className="flex items-center">
      {names.map((n, i) => {
        const st = SRC_STYLE[n] ?? { mark: n[0], bg: "#f0f0f0", fg: "#000a14" };
        return (
          <span key={n} title={n} aria-label={n} className="grid shrink-0 place-items-center rounded-full font-semibold ring-2 ring-white" style={{ width: size, height: size, marginLeft: i ? -4 : 0, background: st.bg, color: st.fg, fontSize: size * 0.45, zIndex: names.length - i }}>
            {st.mark === "you" ? <svg viewBox="0 0 20 20" width={size * 0.6} height={size * 0.6} fill="currentColor"><circle cx="10" cy="7" r="3.5" /><path d="M3.5 17a6.5 6.5 0 0 1 13 0Z" /></svg> : st.mark}
          </span>
        );
      })}
    </span>
  );
}

function Working({ steps, at, sources }: { steps: string[]; at: number; sources?: string[] }) {
  const done = at >= steps.length;
  const [open, setOpen] = useState(false);
  if (done)
    return (
      <div className="flex flex-col gap-2">
        <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 self-start text-[13px] text-[#6b6b6b] hover:text-[#000a14]">
          Worked for {steps.length}s{sources ? <><span>·</span><SourceDots names={sources} size={20} /><span>{sources.length} sources</span></> : ""} <span className={`transition-transform ${open ? "rotate-90" : ""}`}>›</span>
        </button>
        {open && (
          <div className="flex flex-col gap-1.5 border-l-2 border-[#f0f0f0] pl-3 text-[13px] text-[#6b6b6b]">
            {steps.map((x) => <span key={x} className="flex items-center gap-2"><span className="text-good">✓</span>{x}</span>)}
            {sources && <span className="flex items-center gap-2 pt-1"><SourceDots names={sources} /><span className="text-[12px]">{sources.join(", ")}</span></span>}
          </div>
        )}
      </div>
    );
  return (
    <div className="flex flex-col gap-1.5 text-[14px]">
      {steps.slice(0, at + 1).map((x, i) =>
        i < at ? (
          <span key={x} className="flex items-center gap-2 text-[#6b6b6b]"><span className="text-good">✓</span>{x}</span>
        ) : (
          <span key={x} className="flex items-center gap-2"><span className="relative grid size-3.5 place-items-center"><span className="absolute size-3.5 animate-ping rounded-full bg-[#99d5ff]" /><span className="size-2 rounded-full bg-[#000a14]" /></span><span className="os-shimmer font-medium">{x}</span></span>
        ),
      )}
    </div>
  );
}

function ctxKind(q: string): Kind {
  const s = q.toLowerCase();
  if (/hold|book|grab|reserve/.test(s)) return "hold";
  if (/similar|cheaper|else|other|like this/.test(s)) return "similar";
  if (/watch|next week|tell me|notify|again/.test(s)) return "watch";
  return "about";
}

function Chat() {
  const params = useSearchParams();
  // The "Bilt today / With Open Seats" toggle was removed (Kaya, Dec 12); chat always shows the Open Seats version.
  const mode = "proposed" as "current" | "proposed";
  const [turns, setTurns] = useState<Turn[]>(() => {
    const q = params.get("q");
    const c = params.get("ctx");
    if (q && c && LISTINGS.some((l) => l.id === c)) return [{ you: q, kind: ctxKind(q), ctx: c }];
    return q ? [{ you: STARTER[q] ?? q, kind: STARTER[q] ? (q as Kind) : route(q) }] : [];
  });
  const [draft, setDraft] = useState("");
  const [held, setHeld] = useState<Held>(null);
  const [review, setReview] = useState(false);
  const [booked, setBooked] = useState<{ id: string; slot: string } | null>(null);
  const [following, setFollowing] = useState(false);
  const [sidebar, setSidebar] = useState(true);
  // A bell tapped on the dashboard arrives as ?ctx=<listing id> and stays attached as the context node.
  const [ctx, setCtx] = useState<string | null>(() => { const c = params.get("ctx"); return c && LISTINGS.some((l) => l.id === c) ? c : null; });
  const [progress, setProgress] = useState<Record<number, number>>({});
  const count = useRef(turns.length);
  const run = (ti: number, kind: Kind) => {
    const n = STEPS[kind].length;
    setProgress((p) => ({ ...p, [ti]: 0 }));
    for (let k = 1; k <= n; k++) setTimeout(() => setProgress((p) => ({ ...p, [ti]: k })), k * 800);
  };
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [turns, held, progress]);
  useEffect(() => {
    if (turns.length) {
      const first = turns[0];
      const t = setTimeout(() => run(0, first.kind), 0);
      const h = first.kind === "hold" && first.ctx ? setTimeout(() => setHeld({ turn: -1, id: first.ctx as string, slot: SLOT_OF(first.ctx as string) }), STEPS.hold.length * 800) : undefined;
      return () => { clearTimeout(t); if (h) clearTimeout(h); };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ctxRoute = ctxKind;
  const send = (text: string, kind?: Kind) => {
    const ti = count.current;
    count.current += 1;
    if (ctx) {
      const k = kind ?? ctxRoute(text);
      setTurns((t) => [...t, { you: text, kind: k, ctx }]);
      run(ti, k);
      if (k === "hold") setTimeout(() => setHeld({ turn: -1, id: ctx, slot: SLOT_OF(ctx) }), STEPS.hold.length * 800);
    } else {
      const k = kind ?? route(text);
      setTurns((t) => [...t, { you: text, kind: k }]);
      run(ti, k);
    }
    setDraft("");
  };
  const ctxL = ctx ? L(ctx) : null;
  const ctxNode: Ctx | null = ctxL ? { title: ctxL.title, place: ctxL.merchant, img: ctxL.image } : null;
  const heldL = held ? L(held.id) : null;

  return (
    <div className="flex h-screen bg-[#ffffff] pl-2 pt-2 text-[#000a14]">
      {sidebar && (
        <aside className="flex h-[calc(100vh-16px)] w-[324px] shrink-0 flex-col items-center overflow-hidden rounded-[16px] border border-[#e1e3e4] pt-5">
          <div className="flex h-[22px] w-[296px] items-center justify-between">
            <Wordmark />
            <button aria-label="Toggle sidebar" onClick={() => setSidebar(false)} className="text-[#000a14]"><Icon name="sidebar" size={16} /></button>
          </div>
          <div className="flex w-[286px] flex-col py-[29px]">
            <button onClick={() => { setTurns([]); setHeld(null); setProgress({}); count.current = 0; }} className="flex h-12 items-center gap-2.5 px-2.5 text-[15px]"><Icon name="compose" size={16} />New Chat</button>
            <div className="flex flex-col gap-4 py-4">
              <p className="px-2.5 text-[15px] font-medium text-[#696b6d]">History</p>
              <div className="flex flex-col">
                {[["Date night picks near home", "now"], ["Here are a few options for clas…", "5m"], ["There is no set limit on how m…", "2mo"]].map(([t, a], i) => (
                  <div key={t} className={`flex h-12 items-center justify-between rounded-[12px] px-2.5 ${i === 0 ? "bg-[#f0f0f0]" : ""}`}>
                    <span className="truncate pr-3 text-[15px]">{t}</span><span className="text-[11px] text-[#696b6d]">{a}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col pb-[15px] pt-1.5">
        <div className="flex h-8 items-start justify-between pl-4 pr-3">
          <div className="flex items-center gap-2">
            {!sidebar && <RoundBtn icon="sidebar" label="Show sidebar" onClick={() => setSidebar(true)} />}
          </div>
          <div className="flex gap-2">
            <RoundBtn icon="compose" label="Start new chat" onClick={() => { setTurns([]); setHeld(null); setProgress({}); count.current = 0; }} />
            <RoundBtn icon="collapse" label="Collapse chat" href="/desktop" />
          </div>
        </div>

        <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center overflow-y-auto py-8 pl-3.5">
          {turns.length === 0 ? (
            <div className="m-auto flex flex-col items-center text-center">
              <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
              <p className="mt-2 text-[17px] font-medium">Welcome, Eileen</p>
              <p className="mt-1.5 text-[13px] text-[#6b6b6b]">Your concierge handles payments, reservations, and trips around your home.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {Object.entries(STARTER).slice(0, 4).map(([k, v]) => (
                  <button key={k} onClick={() => send(v, k as Kind)} className="h-[34px] rounded-full bg-[#f0f0f0] px-4 text-[13px]">{v}</button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex w-full max-w-[760px] flex-col gap-5">
              {turns.map((t, ti) => {
                const set = t.kind in SETS ? SETS[t.kind as keyof typeof SETS] : null;
                return (
                  <div key={ti} className="flex flex-col gap-5">
                    <div className="flex flex-col items-end gap-2">
                      {t.ctx && <span className="flex items-center gap-2 rounded-full border border-[#e1e3e4] py-1 pl-1 pr-3 text-[12.5px] text-[#6b6b6b]"><span className="size-6 overflow-hidden rounded-full"><Art l={L(t.ctx)} small /></span>About: {L(t.ctx).title}</span>}
                      <div className="max-w-[656px] rounded-[16px] rounded-br-[6px] bg-[#000a14] px-4 py-3 text-[15px] leading-[20px] text-[#ffffff]">{t.you}</div>
                      <span className="text-[11px] text-[#696b6d]">Now</span>
                    </div>
                    <div className="flex flex-col gap-[15px]">
                      {mode === "proposed" && <Working steps={STEPS[t.kind]} at={progress[ti] ?? STEPS[t.kind].length} sources={SOURCES[t.kind]} />}
                      {mode === "proposed" && (progress[ti] ?? 99) < STEPS[t.kind].length ? null : <div className="os-reveal flex flex-col gap-[15px]">
                      {t.ctx && mode === "proposed" ? (
                        <CtxAnswer t={t} />
                      ) : mode === "current" ? (
                        <div className="flex flex-col gap-[13px] text-[15px] leading-[20px]">
                          <p>To find the best experiences near you, could you confirm your location? You can share a specific neighborhood or address in NYC (like Midtown or Brooklyn), or let me know if you&rsquo;d like to use your home address.</p>
                          <p className="leading-[22px]">In the meantime, you can check out all available events and book directly on the <span className="font-medium underline">Browse Experiences</span> page!</p>
                        </div>
                      ) : t.kind === "rule" ? (
                        <RuleAnswer />
                      ) : set ? (
                        <>
                          <AskSummary items={set.ask} />
                          <p className="text-[15px] leading-[22px]">{set.intro}</p>
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            {set.picks.map((p) => (
                              <Card key={p.id} p={p} asking={ctx === p.id} onAsk={() => setCtx(ctx === p.id ? null : p.id)} held={held?.turn === ti && held.id === p.id ? held.slot : null} onHold={(slot) => setHeld({ turn: ti, id: p.id, slot })} onCancel={() => setHeld(null)} onReview={() => setReview(true)} />
                            ))}
                          </div>
                          <Chips options={set.refine} onPick={(o) => send(o, t.kind)} />
                        </>
                      ) : t.kind === "refine" ? (
                        <>
                          <p className="text-[15px] leading-[22px]">Happy to help. Two quick picks and I&rsquo;ll find what&rsquo;s open near home.</p>
                          <Refine onDone={(k) => send(k === "fitness" ? "Show me fitness classes" : k === "date" ? "Show me live music and comedy" : "Show me anything tonight", k as Kind)} />
                        </>
                      ) : (
                        <p className="text-[15px] leading-[22px]">I can help with that in the full concierge. This prototype covers last-minute experiences: try &ldquo;anything tonight near me?&rdquo;</p>
                      )}
                      <Feedback />
                      </div>}
                    </div>
                  </div>
                );
              })}
              <div ref={end} />
            </div>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 pl-3.5">
          {held && heldL && mode === "proposed" && (
            <div className="flex w-full max-w-[760px] items-center gap-3 rounded-[16px] bg-[#000a14] px-4 py-3 text-white">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium">{heldL.merchant} · {held.slot} · 2 seats held</div>
                <div className="text-[12.5px] text-white/60">Held · not paid yet · <Countdown minutes={10} /> left · {price(heldL)} per seat</div>
              </div>
              <button onClick={() => setReview(true)} className="h-9 whitespace-nowrap rounded-full bg-[#99d5ff] px-4 text-[13px] font-medium text-[#000a14]">Review held order</button>
              <button aria-label="Cancel hold" onClick={() => setHeld(null)} className="text-[20px] text-white/60">×</button>
            </div>
          )}
          {booked && !held && mode === "proposed" && (
            <div className="flex w-full max-w-[760px] items-center gap-3 rounded-[16px] bg-[#eef7f1] px-4 py-3">
              <span className="text-good">✓</span>
              <div className="min-w-0 flex-1 text-[14px]"><b className="font-medium">Booked: {L(booked.id).merchant} · {booked.slot} · 2 seats.</b> <span className="text-[#4d6b59]">{following ? `Following ${L(booked.id).merchant}. You’ll hear first when they open seats.` : "Paid and confirmed."}</span></div>
              {!following && <button onClick={() => setFollowing(true)} className="h-9 whitespace-nowrap rounded-full bg-[#000a14] px-4 text-[13px] font-medium text-white">Follow {L(booked.id).merchant}</button>}
              <button aria-label="Dismiss" onClick={() => setBooked(null)} className="text-[20px] text-[#4d6b59]">×</button>
            </div>
          )}
          {ctx && mode === "proposed" && (
            <div className="flex w-full max-w-[760px] flex-wrap gap-2">
              {CTX_SUGGEST.map((q) => <button key={q} onClick={() => send(q)} className="h-[34px] rounded-full bg-[#f0f0f0] px-4 text-[13px]">{q}</button>)}
            </div>
          )}
          <Composer value={draft} onChange={setDraft} onSend={() => draft.trim() && send(draft.trim())} width="min(760px, 100%)" context={mode === "proposed" ? ctxNode : null} onClearContext={() => setCtx(null)} />
        </div>
      </div>
      {review && held && <Checkout id={held.id} slot={held.slot} onClose={() => setReview(false)} onDone={() => { setBooked({ id: held.id, slot: held.slot }); setHeld(null); setReview(false); }} />}
    </div>
  );
}

export default function ChatPage() {
  return <Suspense fallback={null}><Chat /></Suspense>;
}
