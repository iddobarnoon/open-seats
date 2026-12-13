"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { Composer, Icon, RoundBtn, Wordmark } from "@/components/desktop/Shell";
import { ExperienceFeed } from "@/components/desktop/ExperienceFeed";
import { AskBell, AskProvider, FadeRail, type AskCtx } from "@/components/desktop/Ask";
import { LocationPicker, PLACES, type Place } from "@/components/desktop/LocationPicker";

/* Desktop · Neighborhood dashboard, from Kaya's Figma frame "Current Dashboard" (6:2): left nav, "Your benefits"
   carousel, Concierge services, and the map + concierge panel on the right. Open Seats enters through the concierge:
   a suggestion chip and the Experiences row open the full chat (Figma "Current Chat", 9:2) at /desktop/chat. */

const NAV = [["pin", "Neighborhood"], ["home", "My Home"], ["plane", "Travel"], ["rewards", "Rewards"], ["wallet", "Wallet"]] as const;
const BENEFITS = [
  { icon: "cal", title: "Your Rent Day picks are live", body: "Rent is paid. This month’s picks near home, plus seats that opened this morning.", tone: "url(/img/supper.webp) center/cover", href: "/desktop/chat?q=rentday" },
  { icon: "wallet", title: "$40 Bilt Cash expires Jan 2", body: "Three seats near home it fully covers. Use it before it’s gone.", tone: "url(/img/gig.webp) center/cover", href: "/desktop/chat?q=cash" },
  { icon: "home", title: "New to Chowning Place?", body: "A starter set of places your new neighbors go most.", tone: "url(/img/ramen.webp) center/cover", href: "/desktop/chat?q=newhere" },
  { icon: "bag", title: "Redeem points on purchases at Amazon.com", body: "Cover all or part of your purchases when you link your Amazon.com account.", tone: "linear-gradient(135deg,#d8c2a4,#9a7a57)" },
  { icon: "bed", title: "Unlock a $100 hotel credit", body: "Book a stay through the Bilt Travel Portal and redeem Bilt Cash for a $100 credit.", tone: "linear-gradient(135deg,#a9b6c4,#4c5a6b)" },
  { icon: "gift", title: "Redeem points for gift cards", body: "Turn the points you earn into gift cards at over a range of your favorite brands.", tone: "linear-gradient(135deg,#e5d6cf,#b08f86)" },
  { icon: "spark", title: "Last-minute seats near you", body: "Classes and workshops that just opened up tonight, from your concierge.", tone: "url(/img/pilates.webp) center/cover", href: "/desktop/chat?q=tonight" },
];
const SERVICES = [
  { kicker: "Dining", title: "Book a Reservation", img: "url(/img/supper.webp) center/cover", href: "#" },
  { kicker: "Buy a Home", title: "Find the perfect home", img: "linear-gradient(135deg,#c9cfc2,#6f7a69)", href: "#" },
];
const CHIPS = [
  { icon: "pharmacy", text: "Where's the closest Walgreens?", q: "walgreens" },
  { icon: "dumbbell", text: "Book a SoulCycle class", q: "fitness" },
  { icon: "wallet", text: "Use my Bilt Cash before it expires", q: "cash" },
  { icon: "spark", text: "Last-minute seats tonight", q: "tonight", fresh: true },
];

export default function Dashboard() {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [place, setPlace] = useState<Place>(PLACES[0]);
  const [radius, setRadius] = useState(Infinity);
  const [picking, setPicking] = useState(false);
  const [ask, setAsk] = useState<AskCtx | null>(null);
  const [askKey, setAskKey] = useState(0);
  const closePicker = useCallback(() => setPicking(false), []);
  const openAsk = (c: AskCtx) => { setAsk(c); setAskKey((k) => k + 1); setPicking(false); };
  const [navOpen, setNavOpen] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const go = (q: string) => {
    if (ask?.kind === "listing" && ask.id) return router.push(`/desktop/chat?q=${encodeURIComponent(q)}&ctx=${ask.id}`);
    router.push(`/desktop/chat?q=${encodeURIComponent(ask ? `${q} (about: ${ask.title}, ${ask.place})` : q)}`);
  };
  const slide = (d: number) => rail.current?.scrollBy({ left: d * 300, behavior: "smooth" });

  return (
    <AskProvider value={openAsk}>
    <div className="flex min-h-screen justify-center bg-[#ffffff] text-[#000a14]">
      <div className="flex w-full max-w-[1512px]">
        {/* Sidebar, collapsible to an icon rail (Kaya, Dec 12: "so there's more space for the main part"). Starts collapsed. */}
        <aside className={`sticky top-0 flex h-screen shrink-0 flex-col justify-between self-start overflow-hidden px-[18px] pb-8 pt-7 transition-[width] duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-[width] ${navOpen ? "w-[245px]" : "w-[84px]"}`}>
          {/* Nothing inside reflows or swaps while the rail opens: icons sit in fixed 48px cells, labels are always
              rendered and fade, and the logo cross-fades. Only the width animates. */}
          <div>
            <div className="relative h-12">
              <span aria-label="Bilt" className={`absolute left-0 top-0 grid size-12 place-items-center transition-opacity duration-200 ${navOpen ? "opacity-0" : "opacity-100 delay-150"}`}><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg></span>
              <span aria-hidden={!navOpen} className={`absolute left-3 top-0 flex h-12 items-center whitespace-nowrap transition-[opacity,transform] duration-300 ${navOpen ? "translate-x-0 opacity-100 delay-100" : "-translate-x-2 opacity-0"}`}><Wordmark /></span>
            </div>
            <button onClick={() => setNavOpen(!navOpen)} aria-label={navOpen ? "Collapse sidebar" : "Expand sidebar"} title={navOpen ? "Collapse" : "Expand"} className="mt-4 grid size-12 place-items-center rounded-full text-[#6b6b6b] outline-none transition-colors hover:bg-[#f0f0f0] hover:text-[#000a14] focus:outline-none">
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" /><path d="M7.5 3.5v13" /><path d="M11 8l2 2-2 2" className={`origin-[12px_10px] transition-transform duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${navOpen ? "rotate-180" : ""}`} /></svg>
            </button>
            <nav className="mt-[90px] flex flex-col">
              {NAV.map(([icon, label], i) => (
                <a key={label} href="#" title={navOpen ? undefined : label} className={`flex h-[52px] items-center whitespace-nowrap rounded-full text-[15px] font-medium transition-colors hover:bg-[#f8f8f8] ${i === 0 ? "text-[#000a14]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
                  <span className="grid size-12 shrink-0 place-items-center"><Icon name={icon} /></span>
                  <span className={`pl-0.5 transition-[opacity,transform] duration-300 ${navOpen ? "translate-x-0 opacity-100 delay-100" : "-translate-x-2 opacity-0"}`} aria-hidden={!navOpen}>{label}</span>
                </a>
              ))}
            </nav>
          </div>
          <div className="flex flex-col gap-2">
            <RoundBtn icon="cal" label="Calendar" size={48} />
            <RoundBtn icon="map" label="Map" size={48} />
            <span className="grid size-12 place-items-center rounded-full bg-[#f0f0f0] text-[17px] font-semibold">EY</span>
          </div>
        </aside>

        {/* Neighborhood benefits */}
        <main className="min-w-0 flex-1 pb-16 pl-[60px] pr-6 pt-[30px]">
          {/* One Neighborhood page (Kaya, Dec 12): where you're searching from, your benefits, then explore. */}
          <div className="relative mb-7 inline-block">
            <button onClick={() => setPicking(!picking)} aria-expanded={picking} className={`flex items-center gap-3 rounded-full py-1 pr-3 text-left outline-none transition-colors hover:bg-[#f8f8f8] focus:outline-none ${picking ? "bg-[#f8f8f8]" : ""}`}>
              <span className="grid size-10 place-items-center rounded-full bg-[#f0f7fe] text-[#2f6aa3]"><Icon name={place.icon} size={18} /></span>
              <span className="text-[15px] font-semibold">{place.label}</span>
              <span className="text-[15px] text-[#8f9294]">{place.area}{Number.isFinite(radius) ? ` · within ${radius} mi` : ""}</span>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className={`transition-transform duration-200 ${picking ? "rotate-180" : ""}`}><path d="M5 8l5 5 5-5" /></svg>
            </button>
            {picking && <LocationPicker place={place} radius={radius} onPlace={setPlace} onRadius={setRadius} onClose={closePicker} />}
          </div>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-[21px] font-medium leading-[28px]">Your benefits in {place.short}</h1>
              <p className="mt-[7px] text-[15px] text-[#6b6b6b]">Curated by your concierge</p>
            </div>
            <div className="flex gap-3 py-[11px]">
              <RoundBtn icon="left" label="Previous benefit" onClick={() => slide(-1)} />
              <RoundBtn icon="right" label="Next benefit" onClick={() => slide(1)} />
            </div>
          </div>
          <div className="mt-1">
            <FadeRail railRef={rail} className="flex gap-[19px] pb-2 pr-20">
              {BENEFITS.map((b) => (
                <article key={b.title} className="relative flex h-[327px] w-[280px] shrink-0 flex-col overflow-hidden rounded-[32px] border border-[#dddfe1] bg-[#ffffff] shadow-[0_2px_4px_rgba(0,0,0,0.13)]">
                  <div className="h-[196px] p-[25px]">
                    <Icon name={b.icon} size={23} />
                    <div className="flex flex-col gap-2 py-[13px]">
                      <h3 className="pr-6 text-[17px] font-medium leading-[24px]">{b.title}</h3>
                      <p className="text-[13px] leading-[18px] text-[#6b6b6b]">{b.body}</p>
                    </div>
                  </div>
                  <AskBell className="absolute right-[20px] top-[20px]" ctx={{ kind: "benefit", title: b.title, place: "Your Bilt benefits", bg: b.tone, prompts: ["What's the best way to use this?", "Show me picks this covers tonight", "When does it run out?"] }} />
                  <div className="h-[131px] w-full" style={{ background: b.tone }} />
                  <a href={"href" in b && b.href ? b.href : "#"} className="absolute bottom-[26px] right-[26px] flex h-8 items-center gap-1 rounded-full bg-[#ffffff] px-4 text-[11px] font-medium">View ↗</a>
                </article>
              ))}
            </FadeRail>
          </div>

          <section className="mt-9">
            <ExperienceFeed cat={cat} setCat={setCat} near={place.id === "home" ? "home" : place.id === "now" ? "you" : place.short} radius={radius} />
          </section>

          <section className="mt-12 max-w-[643px] py-5">
            <h2 className="text-[17px] font-medium leading-[24px]">Concierge services</h2>
            <p className="mt-1 text-[15px] leading-[20px] text-[#6b6b6b]">Earn rewards and have your concierge book your next reservation, fitness class, and more.</p>
            <div className="mt-[15px] flex flex-col gap-3">
              {SERVICES.map((s) => (
                <Link key={s.title} href={s.href} className="flex h-[81px] items-center gap-5 overflow-hidden rounded-[23px] border border-[#e9ebee] bg-[#f8f8f8] pr-5 transition-colors hover:bg-[#f0f0f0]">
                  <span className="h-full w-[121px] shrink-0" style={{ background: s.img }} />
                  <span className="flex flex-1 flex-col gap-[3px]">
                    <span className="text-[11px] text-[#6b6b6b]">{s.kicker}</span>
                    <span className="text-[13px] font-medium">{s.title}</span>
                  </span>
                  <span className="grid size-8 place-items-center rounded-full bg-[#f0f0f0]"><Icon name="right" size={16} /></span>
                </Link>
              ))}
            </div>
          </section>
        </main>

        {/* Map + concierge */}
        <aside className="sticky top-0 flex h-screen w-[343px] shrink-0 flex-col gap-3 self-start pr-[13px] pt-[13px]">
          <div className="relative h-[153px] overflow-hidden rounded-[31px] border border-[#dfe1e2] bg-[#f8f8f8]">
            <svg viewBox="0 0 330 153" className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeWidth="5"><path d="M-10 40 340 110M60-10 120 170M200-10 170 170M-10 120 140 20M240 0l60 160" /></svg>
            <span className="absolute left-[150px] top-[52px] grid size-7 place-items-center rounded-full bg-[#4b78b8] text-white shadow"><Icon name={place.icon} size={14} /></span>
          </div>
          <div className="relative flex h-[660px] flex-col rounded-b-[24px] rounded-t-[32px] border border-[#e2e4e6] bg-[#ffffff]">
            <div className="flex gap-2 p-4">
              <RoundBtn icon="expand" label="Expand concierge" href="/desktop/chat" />
              <RoundBtn icon="list" label="Your concierge settings" href="/desktop/concierge" />
            </div>
            {ask ? (
              /* A bell was tapped: the thing becomes a context node and the panel offers prompts about it. */
              <div key={askKey} className="flex flex-1 flex-col px-5 pb-[150px] animate-[os-ask-in_.35s_cubic-bezier(0.32,0.72,0,1)]">
                <p className="mt-auto text-[12px] font-medium uppercase tracking-[0.08em] text-[#989898]">Ask about this</p>
                <p className="mt-1 text-[17px] font-medium leading-[24px]">{ask.title}</p>
                <p className="mt-0.5 text-[13px] text-[#6b6b6b]">{ask.kind === "listing" ? "Your concierge can answer, compare, or hold seats." : "Refine it in plain words, or start from one of these."}</p>
                <div className="mt-4 flex flex-col items-start gap-2">
                  {ask.prompts.map((q, i) => (
                    <button key={q} onClick={() => go(q)} style={{ animationDelay: `${80 + i * 50}ms` }} className="flex h-[34px] items-center gap-2 rounded-full bg-[#f0f0f0] pl-4 pr-5 text-[13px] text-[#000a14] opacity-0 animate-[os-ask-in_.3s_ease-out_forwards] hover:bg-[#e6e6e6]">
                      <Icon name="spark" size={14} /> {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="mt-[110px] flex flex-col items-center px-4 text-center">
                  <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
                  <p className="mt-2 text-[17px] font-medium leading-[24px] text-[#000a14]">Welcome, Eileen</p>
                  <p className="mt-1.5 w-[300px] text-[13px] leading-[18px] text-[#6b6b6b]">Your concierge handles payments, reservations, and trips around your home.</p>
                  <p className="mt-1.5 text-[11px] text-[#989898]">Powered by Bilt&rsquo;s AI Concierge</p>
                  <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[#6b6b6b]">Tap <span className="grid size-5 place-items-center rounded-full bg-[#f0f0f0]"><Icon name="bell" size={11} /></span> on anything to ask about it</p>
                  <Link href="/desktop/onboarding" className="mt-2 text-[12.5px] font-medium underline underline-offset-4">New here? Tell your concierge what you like</Link>
                </div>
                <div className="absolute bottom-[78px] left-5 flex flex-col items-start gap-2">
                  {CHIPS.map((c) => (
                    <button key={c.text} onClick={() => go(c.q)} className={`flex h-[34px] items-center gap-2 rounded-full pl-4 pr-5 text-[13px] text-[#000a14] ${c.fresh ? "bg-[#99d5ff]" : "bg-[#f0f0f0]"}`}>
                      <Icon name={c.icon} size={15} /> {c.text}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div key={`c${askKey}`} className={`absolute bottom-3 left-[7px] right-[7px] rounded-[29px] ${ask ? "animate-[os-ring_.8s_ease-out]" : ""}`}>
              <Composer value={draft} onChange={setDraft} onSend={() => draft.trim() && go(draft.trim())} context={ask} onClearContext={() => setAsk(null)} />
            </div>
          </div>
        </aside>
      </div>
    </div>
    </AskProvider>
  );
}
