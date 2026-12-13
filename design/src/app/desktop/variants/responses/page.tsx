"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon, Wordmark } from "@/components/desktop/Shell";
import { Art } from "@/components/SeatCard";
import { Countdown } from "@/components/directions/Kit";
import { milesOf } from "@/components/desktop/ExperienceFeed";
import { LISTINGS, pointsFor, type Listing } from "@/lib/listings";

/* Concierge responses: how other AI chats let people steer with generated UI, and a response system for the
   concierge (Kaya, Dec 13: "the chat would allow users to interact and steer the output through generated UI ...
   without prompting more with real words"). Part 1 compares tools, part 2 names the steering patterns, part 3 is a
   live thread built from the concierge's blocks, part 4 is the rules. What other tools do is from their own docs and
   press as of Dec 2026 (links in the table); check before quoting. Listings are sample data. */

const TOOLS: { name: string; returns: string; steer: string; borrow: string; src: [string, string][] }[] = [
  {
    name: "Claude",
    returns: "Interactive charts, diagrams and widgets built inline in the answer (beta since Mar 2026). Separate multiple-choice question cards.",
    steer: "Clicking inside a visual sends a follow-up prompt for you, like “drill into Q3”. Question cards are answered with a tap.",
    borrow: "Every tap is a prompt in disguise. Ask a question as a card when the answer is a choice.",
    src: [["Anthropic", "https://claude.com/blog/claude-builds-visuals"], ["Help", "https://support.claude.com/en/articles/13979539-custom-visuals-in-chat"]],
  },
  {
    name: "ChatGPT",
    returns: "Apps render inline cards, carousels and a fullscreen view (maps, canvases), with the composer kept beside them.",
    steer: "One optional call to action per card. Pick from a carousel. Fullscreen for detailed browsing, then follow up in words.",
    borrow: "Smallest view that gets the job done. One action per card. No scrolling inside cards. Never copy the composer into a card.",
    src: [["UI guidelines", "https://developers.openai.com/apps-sdk/concepts/ui-guidelines"]],
  },
  {
    name: "Perplexity",
    returns: "Answers with sources, shopping cards (price, seller, pros and cons) and hotel booking inside the answer.",
    steer: "Follow-up questions to tap, buy or book from the card, and the assistant keeps context across follow-ups.",
    borrow: "Show why a pick fits (pros, cons, the source). Let the card finish the job, but keep the merchant link.",
    src: [["Shopping", "https://perplexity.ai/hub/blog/shop-like-a-pro"], ["Hotels", "https://skift.com/2025/03/27/perplexity-now-handles-hotel-bookings-what-our-tests-show/"]],
  },
  {
    name: "Gemini",
    returns: "Generative UI: “dynamic view” codes a one-off interactive page per prompt; “visual layout” is a magazine-style view with tabs.",
    steer: "Tap, scroll and explore inside the generated page. Google notes it can take a minute or more.",
    borrow: "Rich layouts are great but slow. The concierge should use a fixed kit of blocks so answers come back fast and look the same every time.",
    src: [["Google Research", "https://research.google/blog/generative-ui-a-rich-custom-visual-interactive-user-experience-for-any-prompt/"], ["Help", "https://support.google.com/gemini/answer/16741341"]],
  },
];

const PATTERNS: { name: string; when: string; art: React.ReactNode }[] = [
  { name: "Quick replies", when: "The next step is obvious and short.", art: <div className="flex flex-wrap gap-1">{["Cheaper", "Tonight", "Closer"].map((c) => <span key={c} className="rounded-full border border-[#d0d3d6] bg-white px-2 py-0.5 text-[10px]">{c}</span>)}</div> },
  { name: "Pick one", when: "Several real options to compare at a glance.", art: <div className="flex gap-1">{["/img/gig.webp", "/img/pilates.webp", "/img/supper.webp"].map((s) => <span key={s} className="h-12 w-9 rounded-[4px] bg-cover bg-center" style={{ backgroundImage: `url(${s})` }} />)}</div> },
  { name: "Tune", when: "The answer depends on a range: price, time, distance.", art: <div className="w-24"><div className="h-1 rounded-full bg-[#d0d3d6]"><div className="h-1 w-3/5 rounded-full bg-[#99d5ff]" /></div><div className="mt-2 flex gap-1">{["Tonight", "Wknd"].map((c, i) => <span key={c} className={`rounded-full px-2 py-0.5 text-[10px] ${i ? "bg-white" : "bg-[#99d5ff]"}`}>{c}</span>)}</div></div> },
  { name: "Ask a question", when: "The concierge is missing one fact.", art: <div className="w-24 rounded-[6px] bg-white p-1.5 text-[9.5px]"><p className="mb-1 font-medium">Who&rsquo;s coming?</p>{["Just me", "Two of us"].map((c) => <p key={c} className="mt-0.5 rounded-[3px] border border-[#e1e4e6] px-1">{c}</p>)}</div> },
  { name: "Compare", when: "Two or three picks are close.", art: <div className="grid w-24 grid-cols-3 gap-0.5">{Array.from({ length: 9 }).map((_, i) => <span key={i} className={`h-2.5 rounded-[2px] ${i < 3 ? "bg-[#000a14]/70" : "bg-white"}`} />)}</div> },
  { name: "Confirm", when: "Anything that holds, pays or books.", art: <div className="w-24 rounded-[6px] bg-[#000a14] p-1.5 text-[9.5px] text-white"><p>Held · not paid</p><p className="mt-1 rounded-full bg-white px-1.5 text-center text-[#000a14]">Review</p></div> },
  { name: "Watch", when: "Nothing fits yet, so wait for it.", art: <div className="flex w-24 items-center gap-1.5 rounded-[6px] bg-white p-1.5 text-[9.5px]"><span className="h-3 w-5 rounded-full bg-[#99d5ff] p-0.5"><span className="ml-auto block size-2 rounded-full bg-white" /></span>Tell me</div> },
];

const WHEN = ["Tonight", "Tomorrow", "This week"] as const;
type When = (typeof WHEN)[number];
const whenOf = (l: Listing): When => (l.startsIn < 12 ? "Tonight" : l.startsIn < 36 ? "Tomorrow" : "This week");
const TIME: Record<string, string> = { "reformer-9": "7:00 PM", "wheel-101": "7:30 PM", "late-set": "9:30 PM", "sauna-social": "9:00 PM", "open-mic": "8:00 PM", "book-talk": "7:00 PM", "supper-club": "7:00 PM", "tuft-rug": "6:00 PM", "ramen-class": "2:00 PM", salsa: "7:00 PM" };
const cost = (l: Listing) => (l.price === 0 ? "Free" : `${pointsFor(l.price).toLocaleString()} pts`);

/* What a tap leaves behind in the thread: a quiet receipt, so the history still reads without typed words. */
function Receipt({ children }: { children: React.ReactNode }) {
  return <div className="flex justify-end"><span className="os-rise flex items-center gap-1.5 rounded-full border border-[#e1e4e6] px-3 py-1 text-[12.5px] text-[#6b6b6b]"><span className="text-[#99d5ff]">&#8627;</span>{children}</span></div>;
}
function Concierge({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-[#f0f7fe]"><Icon name="bell" size={14} /></span>
      <div className="min-w-0 flex-1 space-y-3">{children}</div>
    </div>
  );
}
function BlockTag({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#989898]">{children}</p>;
}

function Demo() {
  const [when, setWhen] = useState<When | "Any">("Any");
  const [max, setMax] = useState(70);
  const [seats, setSeats] = useState<1 | 2 | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [held, setHeld] = useState<string | null>(null);
  const [watch, setWatch] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const note = (s: string) => setLog((l) => [...l, s]);

  const results = useMemo(() => LISTINGS.filter((l) => (when === "Any" || whenOf(l) === when) && l.price <= max && (seats !== 2 || (l.seats ?? 2) >= 2)).sort((a, b) => a.startsIn - b.startsIn).slice(0, 4), [when, max, seats]);
  const compare = LISTINGS.filter((l) => picked.includes(l.id));
  const hl = held ? LISTINGS.find((l) => l.id === held) : null;

  return (
    <div className="mx-auto w-full max-w-[760px] space-y-5 rounded-[24px] border border-[#ebedef] bg-white p-7">
      <div className="flex justify-end"><p className="rounded-[18px] rounded-br-[6px] bg-[#000a14] px-4 py-2.5 text-[15px] text-white">Something fun after work this week?</p></div>

      <Concierge>
        <p className="text-[15px] leading-relaxed"><b className="font-medium">Here&rsquo;s what&rsquo;s open near home.</b> Tune it below or tap a time to hold a seat. You won&rsquo;t pay anything until you review it.</p>

        <BlockTag>Tune</BlockTag>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[16px] bg-[#f6f7f8] px-4 py-3">
          <div className="flex gap-1">
            {(["Any", ...WHEN] as const).map((w) => (
              <button key={w} onClick={() => { setWhen(w); note(w === "Any" ? "Any day" : w); }} className={`h-8 rounded-full px-3 text-[13px] font-medium transition-colors ${when === w ? "bg-[#000a14] text-white" : "bg-white text-[#000a14] hover:bg-[#eef0f2]"}`}>{w === "Any" ? "Any day" : w}</button>
            ))}
          </div>
          <label className="flex items-center gap-3 text-[13px]">
            <span className="text-[#6b6b6b]">Up to</span>
            <input type="range" min={0} max={70} step={5} value={max} onChange={(e) => setMax(Number(e.target.value))} onPointerUp={() => note(`Up to $${max}`)} className="w-28 accent-[#000a14]" />
            <span className="w-16 font-medium tabular-nums">{max === 0 ? "Free" : `$${max}`}</span>
          </label>
        </div>

        <BlockTag>Pick one</BlockTag>
        {results.length ? (
          <div className="grid grid-cols-2 gap-3">
            {results.map((l) => {
              const on = picked.includes(l.id);
              return (
                <div key={l.id} className={`os-rise overflow-hidden rounded-[14px] border transition-colors ${held === l.id ? "border-[#000a14]" : "border-[#ebedef]"}`}>
                  <div className="relative h-[120px]"><Art l={l} />
                    <button onClick={() => { setPicked((p) => (on ? p.filter((x) => x !== l.id) : [...p, l.id].slice(-3))); if (!on) note(`Compare ${l.merchant}`); }} className={`absolute left-2 top-2 h-7 rounded-full px-2.5 text-[12px] font-medium backdrop-blur ${on ? "bg-[#99d5ff] text-[#000a14]" : "bg-white/85 text-[#000a14]"}`}>{on ? "✓ Comparing" : "+ Compare"}</button>
                  </div>
                  <div className="p-3">
                    <p className="truncate text-[14px] font-medium">{l.title}</p>
                    <p className="mt-0.5 truncate text-[12.5px] text-[#6b6b6b]">{l.merchant} · {milesOf(l)} mi · {whenOf(l)}</p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="rounded-full bg-[#99d5ff] px-2 py-0.5 text-[12px] font-semibold">{cost(l)}</span>
                      <button onClick={() => { setHeld(l.id); note(`Hold ${TIME[l.id] ?? ""} at ${l.merchant}`); }} className="h-8 rounded-full bg-[#000a14] px-3 text-[12.5px] font-medium text-white">{held === l.id ? "Held" : `Hold ${TIME[l.id] ?? ""}`}</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="rounded-[14px] bg-[#f6f7f8] px-4 py-6 text-center text-[14px] text-[#6b6b6b]">Nothing open for that yet.</p>
        )}

        {seats === null && (
          <>
            <BlockTag>Ask a question</BlockTag>
            <div className="rounded-[16px] border border-[#ebedef] p-4">
              <p className="text-[14.5px] font-medium">Is anyone coming with you?</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {([[1, "Just me", "Easier to grab last minute"], [2, "Two of us", "Only shows seats together"]] as const).map(([n, t, sub]) => (
                  <button key={t} onClick={() => { setSeats(n); note(t); }} className="rounded-[12px] border border-[#e1e4e6] px-3 py-2.5 text-left hover:border-[#8f9294]"><span className="block text-[14px] font-medium">{t}</span><span className="text-[12px] text-[#6b6b6b]">{sub}</span></button>
                ))}
              </div>
            </div>
          </>
        )}
      </Concierge>

      {log.map((r, i) => <Receipt key={i}>{r}</Receipt>)}

      {compare.length >= 2 && (
        <Concierge>
          <BlockTag>Compare</BlockTag>
          <div className="overflow-hidden rounded-[16px] border border-[#ebedef] text-[13px]">
            <div className="grid" style={{ gridTemplateColumns: `100px repeat(${compare.length}, 1fr)` }}>
              {[["", (l: Listing) => <span className="font-medium">{l.merchant}</span>], ["When", (l: Listing) => `${whenOf(l)} ${TIME[l.id] ?? ""}`], ["Distance", (l: Listing) => `${milesOf(l)} mi`], ["Cost", (l: Listing) => cost(l)], ["Regular", (l: Listing) => (l.regular ? `$${l.regular}` : "—")], ["", (l: Listing) => <button onClick={() => { setHeld(l.id); note(`Hold ${l.merchant}`); }} className="h-7 rounded-full bg-[#000a14] px-3 text-[12px] font-medium text-white">Hold</button>]].map(([label, cell], r) => (
                <div key={r} className={`contents ${r % 2 ? "" : "[&>*]:bg-[#fafafa]"}`}>
                  <span className="px-3 py-2 text-[#8f9294]">{label as string}</span>
                  {compare.map((l) => <span key={l.id} className="px-3 py-2">{(cell as (l: Listing) => React.ReactNode)(l)}</span>)}
                </div>
              ))}
            </div>
          </div>
        </Concierge>
      )}

      {hl && (
        <Concierge>
          <BlockTag>Confirm</BlockTag>
          <div className="os-rise flex items-center gap-3 rounded-[16px] bg-[#000a14] p-3 text-white">
            <span className="size-12 shrink-0 overflow-hidden rounded-[10px]"><Art l={hl} small /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium">{hl.title}</p>
              <p className="text-[12.5px] text-white/60">Held · not paid yet · <Countdown minutes={10} /> left</p>
            </div>
            <button className="h-8 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#000a14]">Review held order</button>
            <button onClick={() => { setHeld(null); note("Released the hold"); }} className="px-1 text-[12.5px] text-white/60 hover:text-white">Release</button>
          </div>
        </Concierge>
      )}

      <Concierge>
        <BlockTag>Watch</BlockTag>
        <button onClick={() => { setWatch(!watch); note(watch ? "Stopped watching" : "Watch for more like this"); }} className="flex w-full items-center gap-3 rounded-[16px] border border-[#ebedef] px-4 py-3 text-left">
          <span className={`flex h-6 w-10 shrink-0 rounded-full p-0.5 transition-colors ${watch ? "bg-[#99d5ff]" : "bg-[#e1e4e6]"}`}><span className={`size-5 rounded-full bg-white shadow transition-transform ${watch ? "translate-x-4" : ""}`} /></span>
          <span className="text-[14px]">Tell me when more open {when === "Any" ? "this week" : when.toLowerCase()}{max < 70 ? `, up to $${max}` : ""}</span>
        </button>
      </Concierge>

      <div className="flex items-center gap-2 rounded-full border border-[#e1e4e6] px-4 py-3 text-[14px] text-[#989898]">Ask anything, or just tap above<span className="ml-auto grid size-8 place-items-center rounded-full bg-[#000a14] text-white">&uarr;</span></div>
    </div>
  );
}

const RULES: [string, string][] = [
  ["Fixed kit, fast answers", "The concierge picks from a small set of blocks instead of coding a new page per answer, so replies come back fast and look the same every time."],
  ["Every tap is a prompt", "A tap changes the answer the way a typed sentence would, and leaves a small receipt in the thread so the history still makes sense."],
  ["One main action per card", "A card does one thing, like Hold. Comparing and asking stay secondary."],
  ["Smallest block that works", "Quick replies before a question, a question before a form. Cards size to their content, with no scrolling inside them."],
  ["Holding, paying and booking stay separate", "A hold only reserves the seat. Paying and booking always go through a Confirm block and the member's yes."],
  ["The composer is always there", "Typing is never blocked. Blocks are shortcuts, not the only way through."],
];

export default function Responses() {
  return (
    <div className="min-h-screen bg-white pb-24 text-[#000a14]">
      <header className="flex items-center justify-between px-8 py-6">
        <Link href="/desktop"><Wordmark /></Link>
        <span className="text-[13px] text-[#6b6b6b]">Exploration · Concierge responses</span>
      </header>
      <main className="mx-auto max-w-[1080px] px-8">
        <h1 className="text-[34px] font-medium tracking-[-0.02em]">Steering the concierge without typing</h1>
        <p className="mt-2 max-w-[640px] text-[15px] text-[#6b6b6b]">How other AI chats return interactive UI, the patterns they share, and a block kit for the concierge with a live thread you can tap through.</p>

        <h2 className="mt-14 text-[20px] font-medium">1 · How others do it</h2>
        <div className="mt-4 overflow-hidden rounded-[16px] border border-[#ebedef] text-[13.5px]">
          <div className="grid grid-cols-[110px_1fr_1fr_1fr] bg-[#fafafa] text-[12px] font-medium text-[#8f9294]">{["", "What it returns", "How you steer", "What to borrow"].map((h) => <span key={h} className="px-4 py-2.5">{h}</span>)}</div>
          {TOOLS.map((t) => (
            <div key={t.name} className="grid grid-cols-[110px_1fr_1fr_1fr] border-t border-[#ebedef] leading-relaxed">
              <span className="px-4 py-3.5 font-medium">{t.name}<span className="mt-1 block space-x-2 text-[11.5px] font-normal">{t.src.map(([n, u]) => <a key={u} href={u} target="_blank" rel="noreferrer" className="text-[#6b6b6b] underline underline-offset-2">{n}</a>)}</span></span>
              <span className="px-4 py-3.5 text-[#4a4d50]">{t.returns}</span>
              <span className="px-4 py-3.5 text-[#4a4d50]">{t.steer}</span>
              <span className="px-4 py-3.5">{t.borrow}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-[#989898]">From each company&rsquo;s docs and press, checked Dec 13, 2026. Features change often.</p>

        <h2 className="mt-14 text-[20px] font-medium">2 · Steering patterns</h2>
        <div className="mt-4 grid grid-cols-7 gap-3">
          {PATTERNS.map((p) => (
            <div key={p.name} className="flex flex-col gap-3 rounded-[16px] bg-[#f6f7f8] p-3">
              <div className="grid h-[84px] place-items-center rounded-[10px] bg-[#eceef0]">{p.art}</div>
              <div><p className="text-[13.5px] font-medium">{p.name}</p><p className="mt-0.5 text-[12px] leading-snug text-[#6b6b6b]">{p.when}</p></div>
            </div>
          ))}
        </div>

        <h2 className="mt-14 text-[20px] font-medium">3 · The concierge kit, live</h2>
        <p className="mb-5 mt-1 text-[14px] text-[#6b6b6b]">Tap the day, drag the price, answer the question, compare two picks, hold one. Each block is labeled.</p>
        <Demo />

        <h2 className="mt-14 text-[20px] font-medium">4 · Rules for the system</h2>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {RULES.map(([t, b]) => <div key={t} className="rounded-[16px] border border-[#ebedef] p-4"><p className="text-[14.5px] font-medium">{t}</p><p className="mt-1 text-[13px] leading-relaxed text-[#6b6b6b]">{b}</p></div>)}
        </div>
      </main>
    </div>
  );
}
