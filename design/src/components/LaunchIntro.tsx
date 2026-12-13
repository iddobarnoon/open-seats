"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon, Wordmark } from "@/components/desktop/Shell";
import { L } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";
import { pointsFor } from "@/lib/listings";

/* Launch intro, played in front of onboarding like a short launch video (Kaya, Dec 12, Figma Brainstorm frames).
   Reworked Dec 13 (Kaya: "comprehensive storytelling", less repetitive copy, a fuller scene 3, and
   scenes 5 and 6 merged). One line of story per scene, each saying something the last one didn't:
     1 Open Seats         the brand
     2 Introducing        what it is (the promo video)
     3 Every night        the problem: good seats go empty
     4 Your concierge     how: it spots them when they open, near you, when you're free
     5 First dibs         the payoff: neighbor prices, paid with points, Bilt Cash or card
     6 Your week          the value: free evenings fill in with things to do (Kaya chose this over a savings tally)
     7 Make it yours      the handoff into onboarding
   Plays on its own with a plain progress line (no pause or step controls, Kaya Dec 13). Photos are the project's own; listings and deals are sample data. */

const SCENES = [
  { label: "Open Seats", ms: 2400 },
  { label: "Introducing", ms: 7500 },
  { label: "Every night", ms: 8200 },
  { label: "Your concierge", ms: 6000 },
  { label: "First dibs", ms: 6200 },
  { label: "Your week", ms: 8000 },
  { label: "Make it yours", ms: 0 }, // waits for "Get started"
];
export const d = (ms: number) => ({ animationDelay: `${ms}ms` });

export const Title = ({ children, sub, delay = 0 }: { children: React.ReactNode; sub?: React.ReactNode; delay?: number }) => (
  <div className="text-center">
    <h1 className="os-rise text-[44px] font-normal leading-[1.1] tracking-[-0.02em]" style={d(delay)}>{children}</h1>
    {sub && <p className="os-rise mx-auto mt-3 max-w-[560px] text-[17px] leading-[1.45] text-[#6b6b6b]" style={d(delay + 200)}>{sub}</p>}
  </div>
);

function Logo() {
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="os-rise scale-[1.6]"><Wordmark /></div>
      <div className="grid grid-cols-6 gap-2.5">
        {Array.from({ length: 12 }).map((_, i) => <span key={i} className="os-light size-4 rounded-[5px]" style={d(350 + ((i * 7) % 12) * 70)} />)}
      </div>
      <p className="os-rise font-mono text-[12px] uppercase tracking-[0.3em] text-[#6b6b6b]" style={d(1100)}>Open Seats</p>
    </div>
  );
}

function Hero() {
  return (
    <div className="flex flex-col items-center gap-8">
      <Title sub="Last-minute seats at the classes, shows and hidden spots around your block. Only for Bilt members.">Introducing <span className="relative">Open Seats<span className="absolute left-full top-0 text-[0.55em]" aria-hidden>&trade;</span></span></Title>
      {/* Kaya's promo video (Dec 12), H.264 MP4 without sound so it can autoplay. */}
      <div className="os-rise relative h-[340px] w-[516px] overflow-hidden rounded-[6px] bg-[#000a14]" style={d(400)}>
        <video src="/video/promo.mp4" poster="/video/promo-poster.jpg" autoPlay muted playsInline preload="auto" className="h-full w-full object-cover" />
      </div>
    </div>
  );
}

/* Scene 3, the problem. A loose stack of cards dealt fast, each a little off-angle so the ones behind peek out, with
   the map's small corner radius (Kaya, Dec 13). On the top card every seat starts taken, four empty one by one, then
   fill back in blue: Bilt members take them. */
const SPOTS: [string, string, number, number][] = [
  ["/img/bookstore.webp", "Author talk · 7 PM", -9, -46],
  ["/img/ramen.webp", "Ramen class · 6 PM", 7, 42],
  ["/img/gig.webp", "Late set · 9:30 PM", -5, -24],
  ["/img/sauna.webp", "Bathhouse · 9 PM", 4, 26],
  ["/img/supper.webp", "Supper club · 8 PM", -2, -8],
  ["/img/pilates.webp", "Reformer · 7 PM", 1.5, 6],
];
const STACK_GAP = 130;
const SEATS = 10;
const OPEN = 4;
function EmptySeats() {
  const top = SPOTS.length - 1;
  const seatsAt = 300 + top * STACK_GAP + 600;
  return (
    <div className="flex items-center gap-20">
      <div className="max-w-[420px] text-left">
        <h1 className="os-rise text-[44px] font-normal leading-[1.1] tracking-[-0.02em]">Every night, great seats go empty</h1>
        <p className="os-rise mt-4 text-[17px] leading-[1.45] text-[#6b6b6b]" style={d(200)}>A canceled reformer spot. Two stools at the supper club. The last wheel at the pottery studio.</p>
      </div>
      {/* Extra room under the stack: the tilted cards behind reach below the top card (Kaya, Dec 13: spacing). */}
      <div className="flex flex-col items-center gap-14">
        <div className="relative h-[380px] w-[300px]">
          {SPOTS.map(([img, what, r, x], i) => (
            <div key={img} className="os-deal absolute inset-0 overflow-hidden rounded-[6px] bg-[#e1e4e6] shadow-[0_6px_18px_rgba(0,10,20,0.16)]" style={{ ["--r" as string]: `${r}deg`, ["--x" as string]: `${x}px`, ...d(300 + i * STACK_GAP) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img} alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/0 to-black/0" />
              <div className="absolute inset-x-4 bottom-4">
                <p className="text-[15px] font-medium text-white">{what}</p>
                {i === top && (
                  <div className="mt-2.5 flex gap-1.5">
                    {Array.from({ length: SEATS }).map((_, k) => {
                      const o = k - (SEATS - OPEN);
                      return <span key={k} className={`size-2.5 rounded-[3px] border-[1.5px] ${o >= 0 ? "vx-seat" : "border-white bg-white"}`} style={o >= 0 ? d(seatsAt + o * 260) : undefined} />;
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="os-rise flex items-center gap-2 text-[15px] text-[#6b6b6b]" style={d(seatsAt + (OPEN - 1) * 260 + 2900)}>
          <span className="size-2.5 rounded-[3px] bg-[#99d5ff]" />
          <span><b className="font-medium text-[#000a14]">{OPEN} open seats</b>, filled by Bilt members</span>
        </p>
      </div>
    </div>
  );
}

/* Scene 4, kept as Kaya liked it: the map with a seat opening nearby. Copy now says how, not "near you" again. */
function MapScene() {
  const pins = [[38, 66], [52, 53], [61, 73], [30, 45], [70, 42]];
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="os-rise relative h-[340px] w-[300px] overflow-hidden rounded-[6px] bg-[#eef1f3]">
        <svg viewBox="0 0 300 340" className="absolute inset-0 h-full w-full" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round"><path d="M-10 80 310 140M40-10 120 350M190-10 160 350M-10 260 310 200M250-10 300 120M-10 170 120 150" /><path d="M0 300 C80 270 120 330 300 290" stroke="#cfe3f2" strokeWidth="26" /></svg>
        {pins.map(([x, y], i) => (
          <span key={i} className="os-drop absolute grid size-7 -translate-x-1/2 -translate-y-full place-items-center" style={{ left: `${x}%`, top: `${y}%`, ...d(500 + i * 220) }}>
            <svg viewBox="0 0 20 24" width="22" height="26"><path d="M10 23s8-7.5 8-13a8 8 0 1 0-16 0c0 5.5 8 13 8 13Z" fill="#2f6aa3" /><circle cx="10" cy="10" r="3" fill="#fff" /></svg>
          </span>
        ))}
        <div className="os-slide absolute left-3 right-3 top-3 flex items-center gap-2.5 rounded-[12px] bg-white p-2.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]" style={d(1700)}>
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#99d5ff]"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="#000a14" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg></span>
          <span className="min-w-0"><span className="block text-[13px] font-medium">Still Point Pilates · just opened</span><span className="block text-[11.5px] text-[#6b6b6b]">0.2 mi away · 2 seats left · 40% off</span></span>
        </div>
      </div>
      <Title delay={200} sub="Close to home, and only when you're actually free.">Your concierge spots them<br />the moment they open</Title>
    </div>
  );
}

/* Scene 5, the payoff (old scenes 5 "Amazing! There are Open Seats near you" and 6 "Open seats near home, tonight"
   merged). Cards first, then how you pay. */
function FirstDibs() {
  /* Cleaner cards (Kaya, Dec 13): photos only (no category placeholder), the map's small corner radius, no pills on the
   photo, and one price line: points in the sky pill, then the neighbor price and the regular price struck through. */
  const cards = ["reformer-9", "late-set", "supper-club"].map(L);
  return (
    <div className="flex flex-col items-center gap-10">
      <Title sub="Bilt members see open seats first, at neighbor prices. Pay with points, Bilt Cash or your card.">Turn rent points into experiences</Title>
      <div className="grid grid-cols-3 gap-6">
        {cards.map((l, i) => (
          <div key={l.id} className="os-rise w-[250px] text-left" style={d(450 + i * 160)}>
            <div className="h-[300px] overflow-hidden rounded-[6px] bg-[#eef1f3]"><Art l={l} /></div>
            <p className="mt-3.5 truncate text-[16px] font-medium">{l.title}</p>
            <p className="mt-0.5 text-[13.5px] text-[#6b6b6b]">{l.merchant} · Tonight</p>
            {/* Points lead, in the sky pill (Kaya, Dec 13: "points should be better emphasized"); dollars follow. */}
            <p className="mt-2.5 flex items-center gap-2 text-[14px]">
              <span className="os-pop rounded-full bg-[#99d5ff] px-3 py-1 text-[13.5px] font-semibold text-[#000a14]" style={d(1200 + i * 160)}>{pointsFor(l.price).toLocaleString()} pts</span>
              <span className="text-[#6b6b6b]">or <span className="font-medium text-[#000a14]">${l.price}</span></span>
              {l.regular && <span className="text-[#a0a3a6] line-through">${l.regular}</span>}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* Scene 6, the value: your concierge fills your week (Kaya, Dec 13). One steady line at the top, styled like scene 3's
   caption, with the concierge bell; no rotating status and no moving highlight ("so choppy"). The free evenings fill
   in at an even rhythm and their day turns blue; busy evenings stay quiet. */
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEK_PLAN: (string | null)[] = [null, "late-set", null, "reformer-9", "supper-club", null, "sauna-social"];
const FILL_AT = 900;
const FILL_GAP = 650;
function WeekFills() {
  let n = 0;
  const order = WEEK_PLAN.map((id) => (id ? n++ : -1));
  return (
    <div className="flex flex-col items-center gap-9">
      <p className="os-rise flex items-center gap-2.5 text-[15px] text-[#6b6b6b]" style={d(200)}>
        <span className="grid size-7 place-items-center rounded-full bg-[#99d5ff] text-[#000a14]"><Icon name="bell" size={15} /></span>
        <span><b className="font-medium text-[#000a14]">Your concierge</b>, filling the evenings you&rsquo;re free</span>
      </p>
      <div className="flex gap-3">
        {WEEK.map((day, i) => {
          const id = WEEK_PLAN[i];
          const at = FILL_AT + (order[i] ?? 0) * FILL_GAP;
          return (
            <div key={day} className="os-rise flex flex-col items-center gap-2" style={d(100 + i * 60)}>
              <span className={`text-[13px] font-medium text-[#989898] ${id ? "vx-day" : ""}`} style={id ? d(at) : undefined}>{day}</span>
              <div className="relative grid h-[150px] w-[100px] place-items-center overflow-hidden rounded-[6px] bg-[#f5f6f7]">
                {!id && <span className="text-[12px] text-[#c4c7ca]">Busy</span>}
                {id && <span className="vx-reveal absolute inset-0" style={d(at)}><Art l={L(id)} small /></span>}
              </div>
            </div>
          );
        })}
      </div>
      <Title delay={FILL_AT + 3 * FILL_GAP + 900} sub="Tell it when you're free. It finds seats close to home, holds them at neighbor prices, and fills your week.">Your concierge fills your week</Title>
    </div>
  );
}

/* Scene 7, the handoff: the story ends by asking for the one thing the concierge needs. */
function MakeItYours({ onStart }: { onStart: () => void }) {
  /* A concierge bell rings in at the top; no category chips (Kaya, Dec 13). */
  return (
    <div className="flex flex-col items-center gap-8">
      <span className="os-pop relative grid size-[84px] place-items-center rounded-full bg-[#f0f7fe] text-[#000a14]" style={d(100)}>
        <span className="absolute inset-0 rounded-full animate-[os-ring_1.4s_ease-out_0.9s_1]" />
        <span className="animate-[vx-bell_.9s_ease-in-out_0.6s_both] origin-[50%_20%]"><Icon name="bell" size={40} /></span>
      </span>
      <Title delay={250} sub="Share a little about yourself so your concierge can get to know you and find experiences made for you.">Set up your concierge</Title>
      <button onClick={onStart} className="os-rise h-12 rounded-full bg-[#000a14] px-8 text-[15px] font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98]" style={d(700)}>Get started</button>
    </div>
  );
}

export function LaunchIntro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const last = SCENES.length - 1;
  const finish = useCallback(() => { setLeaving(true); setTimeout(onDone, 400); }, [onDone]);

  /* Plays straight through like a video, then holds on the last scene until "Get started". */
  useEffect(() => {
    if (i === last) return;
    const t = setTimeout(() => setI(i + 1), SCENES[i].ms);
    return () => clearTimeout(t);
  }, [i, last]);

  const scene = [<Logo key="0" />, <Hero key="1" />, <EmptySeats key="2" />, <MapScene key="3" />, <FirstDibs key="4" />, <WeekFills key="5" />, <MakeItYours key="6" onStart={finish} />][i];

  return (
    <div className={`fixed inset-0 z-50 flex flex-col bg-white text-[#000a14] transition-opacity duration-400 ${leaving ? "opacity-0" : "opacity-100"}`}>
      {/* Skip and progress float, so each scene centers on the whole screen (Kaya, Dec 12: "doesn't look properly centered"). */}
      <div className="absolute right-0 top-0 z-10 px-8 py-6">
        <button onClick={finish} className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Skip intro</button>
      </div>
      <div key={i} className="flex flex-1 items-center justify-center px-8">{scene}</div>
      {/* Plain progress line, no controls (Kaya, Dec 13: "keep the bottom like thing how it was before"). */}
      {/* Each segment jumps to its scene (Kaya, Dec 13: "can these be clickable"); the tall hit area keeps them easy to hit. */}
      <div className="absolute inset-x-0 bottom-7 mx-auto flex w-[360px] gap-1.5">
        {SCENES.map((s, k) => (
          <button key={s.label} onClick={() => setI(k)} aria-label={`Go to ${s.label}`} title={s.label} className="group flex-1 py-3 outline-none">
            <span className="block h-[3px] overflow-hidden rounded-full bg-[#e1e4e6] transition-[height,background-color] group-hover:h-[5px] group-hover:bg-[#d0d3d6]">
              {k < i ? <span className="block h-full w-full bg-[#000a14]" /> : k === i ? <span key={i} className="os-bar block h-full w-full bg-[#000a14]" style={{ animationDuration: `${s.ms}ms` }} /> : null}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
