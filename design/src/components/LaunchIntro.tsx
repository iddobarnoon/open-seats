"use client";

import { useEffect, useState } from "react";
import { Wordmark } from "@/components/desktop/Shell";
import { L } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";
import { pointsFor } from "@/lib/listings";

/* Launch intro, played in front of onboarding like a short launch video (Kaya, Dec 12, Figma Brainstorm frames 2, 4,
   3, 7, 8: "Introducing Open Seats", "Now find local experiences near you and get first dibs", the map with a flash
   deal, "Amazing! There are Open Seats near you", "Open seats near home, tonight"). Auto-plays scene by scene, then
   lands on the experiment. Photos are the project's own; the Figma photos couldn't be downloaded from this session.
   Listings and deals are sample data. */

const SCENES = [1700, 6500, 2600, 3200, 3200, 3400];
const d = (ms: number) => ({ animationDelay: `${ms}ms` });
const Title = ({ children, sub, delay = 0 }: { children: React.ReactNode; sub?: string; delay?: number }) => (
  <div className="text-center">
    <h1 className="os-rise text-[44px] font-normal leading-[1.1] tracking-[-0.02em]" style={d(delay)}>{children}</h1>
    {sub && <p className="os-rise mt-3 text-[17px] text-[#6b6b6b]" style={d(delay + 200)}>{sub}</p>}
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
      <Title sub="Classes, workshops, bathhouses and more fun near home. Bilt members get first dibs and neighbor prices.">Introducing <span className="relative">Open Seats<span className="absolute left-full top-0 text-[0.55em]" aria-hidden>&trade;</span></span></Title>
      {/* Kaya's promo video (Dec 12), converted to H.264 MP4 without sound so it can autoplay. */}
      <div className="os-rise relative h-[340px] w-[516px] overflow-hidden rounded-[6px] bg-[#000a14]" style={d(400)}>
        <video src="/video/promo.mp4" poster="/video/promo-poster.jpg" autoPlay muted playsInline preload="auto" className="h-full w-full object-cover" />
      </div>
    </div>
  );
}

function FirstDibs() {
  return (
    <div className="flex flex-col items-center gap-8">
      <Title>Now find local experiences near you<br />and get first dibs</Title>
      <div className="os-rise h-[230px] w-[180px] overflow-hidden rounded-[4px]" style={d(400)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/sauna.webp" alt="" className="os-zoom h-full w-full object-cover" />
      </div>
    </div>
  );
}

function MapScene() {
  const pins = [[38, 56], [52, 42], [61, 63], [30, 34], [70, 30]];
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
      <Title delay={200}>Find live experiences near you<br />based on your timing</Title>
    </div>
  );
}

function ListScene() {
  const rows = ["reformer-9", "wheel-101", "sauna-social"].map(L);
  return (
    <div className="flex w-[880px] flex-col items-center gap-7">
      <Title>Amazing! There are Open Seats near you</Title>
      <div className="flex w-full flex-col">
        {rows.map((l, i) => (
          <div key={l.id} className="os-slide grid grid-cols-[90px_96px_minmax(0,1fr)_auto] items-center gap-5 border-t border-[#f0f0f0] py-3.5 first:border-t-0" style={d(400 + i * 250)}>
            <span><span className="block text-[14px] font-medium">Tonight</span><span className="text-[12px] text-[#6b6b6b]">{l.neighborhood}</span></span>
            <span className="h-[60px] w-[96px] overflow-hidden rounded-[8px]"><Art l={l} small /></span>
            <span className="min-w-0"><span className="block truncate text-[15px] font-medium">{l.title}</span><span className="text-[12.5px] text-[#6b6b6b]">{l.merchant} · {l.category}</span></span>
            <span className="text-right"><span className="block rounded-full bg-[#99d5ff] px-4 py-1.5 text-[13px] font-medium">{pointsFor(l.price).toLocaleString()} pts (${l.price})</span>{l.regular && <span className="mt-1 block text-[11.5px] text-[#8f9294] line-through">${l.regular}</span>}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CardsScene() {
  const cards = ["reformer-9", "late-set", "wheel-101"].map(L);
  return (
    <div className="flex flex-col items-center gap-7">
      <Title sub="Bilt neighbors get first dibs, before anyone else">Open seats near home, tonight</Title>
      <div className="grid grid-cols-3 gap-5">
        {cards.map((l, i) => (
          <div key={l.id} className="os-rise w-[240px]" style={d(500 + i * 220)}>
            <div className="h-[200px] overflow-hidden rounded-[14px]"><Art l={l} /></div>
            <p className="mt-3 text-[16px] font-medium">{l.title}</p>
            <p className="text-[13px] text-[#6b6b6b]">{l.merchant} · {l.neighborhood}</p>
            <span className="mt-2 inline-block rounded-full bg-[#99d5ff] px-3.5 py-1 text-[12.5px] font-medium">{pointsFor(l.price).toLocaleString()} pts (${l.price})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LaunchIntro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (i + 1 < SCENES.length) setI(i + 1);
      else { setLeaving(true); setTimeout(onDone, 500); }
    }, SCENES[i]);
    return () => clearTimeout(t);
  }, [i, onDone]);
  const scene = [<Logo key="0" />, <Hero key="1" />, <FirstDibs key="2" />, <MapScene key="3" />, <ListScene key="4" />, <CardsScene key="5" />][i];
  return (
    <div className={`fixed inset-0 z-50 flex flex-col bg-white text-[#000a14] transition-opacity duration-500 ${leaving ? "opacity-0" : "opacity-100"}`}>
      {/* Skip and progress float, so each scene centers on the whole screen (Kaya, Dec 12: "doesn't look properly centered"). */}
      <div className="absolute right-0 top-0 z-10 px-8 py-6">
        <button onClick={() => { setLeaving(true); setTimeout(onDone, 300); }} className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Skip intro</button>
      </div>
      <div key={i} className="flex flex-1 items-center justify-center px-8">{scene}</div>
      <div className="absolute inset-x-0 bottom-10 mx-auto flex w-[360px] gap-1.5">
        {SCENES.map((ms, k) => (
          <span key={k} className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#e1e4e6]">
            {k < i ? <span className="block h-full w-full bg-[#000a14]" /> : k === i ? <span key={i} className="os-bar block h-full w-full bg-[#000a14]" style={{ animationDuration: `${ms}ms` }} /> : null}
          </span>
        ))}
      </div>
    </div>
  );
}
