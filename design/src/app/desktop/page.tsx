"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Composer, Icon, RoundBtn, Wordmark } from "@/components/desktop/Shell";
import { ExperienceFeed } from "@/components/desktop/ExperienceFeed";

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
  const [where, setWhere] = useState<"home" | "now">("home");
  const [navOpen, setNavOpen] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const go = (q: string) => router.push(`/desktop/chat?q=${encodeURIComponent(q)}`);
  const slide = (d: number) => rail.current?.scrollBy({ left: d * 300, behavior: "smooth" });

  return (
    <div className="flex min-h-screen justify-center bg-[#ffffff] text-[#000a14]">
      <div className="flex w-full max-w-[1512px]">
        {/* Sidebar, collapsible to an icon rail (Kaya, Dec 12: "so there's more space for the main part"). Starts collapsed. */}
        <aside className={`sticky top-0 flex h-screen shrink-0 flex-col justify-between self-start overflow-hidden pb-8 pt-7 transition-[width,padding] duration-300 ease-out ${navOpen ? "w-[245px] px-7" : "w-[84px] px-[18px]"}`}>
          <div>
            <div className="flex h-12 items-center justify-between">
              {navOpen ? <Wordmark /> : <span className="grid size-12 place-items-center" aria-label="Bilt"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg></span>}
            </div>
            <button onClick={() => setNavOpen(!navOpen)} aria-label={navOpen ? "Collapse sidebar" : "Expand sidebar"} title={navOpen ? "Collapse" : "Expand"} className="mt-4 grid size-12 place-items-center rounded-full text-[#6b6b6b] outline-none transition-colors hover:bg-[#f0f0f0] hover:text-[#000a14] focus:outline-none">
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5" /><path d="M7.5 3.5v13" />{navOpen ? <path d="M13 8l-2 2 2 2" /> : <path d="M11 8l2 2-2 2" />}</svg>
            </button>
            <nav className="mt-[90px] flex flex-col">
              {NAV.map(([icon, label], i) => (
                <a key={label} href="#" title={navOpen ? undefined : label} className={`flex h-[52px] items-center gap-2.5 whitespace-nowrap text-[15px] font-medium ${navOpen ? "" : "justify-center rounded-full hover:bg-[#f8f8f8]"} ${i === 0 ? "text-[#000a14]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
                  <Icon name={icon} />{navOpen && <span>{label}</span>}
                </a>
              ))}
            </nav>
          </div>
          <div className={`flex flex-col gap-2 ${navOpen ? "" : "items-center"}`}>
            <RoundBtn icon="cal" label="Calendar" size={48} />
            <RoundBtn icon="map" label="Map" size={48} />
            <span className="grid size-12 place-items-center rounded-full bg-[#f0f0f0] text-[17px] font-semibold">EY</span>
          </div>
        </aside>

        {/* Neighborhood benefits */}
        <main className="min-w-0 flex-1 pb-16 pl-[60px] pr-6 pt-[30px]">
          {/* One Neighborhood page (Kaya, Dec 12): where you're searching from, your benefits, then explore. */}
          <button onClick={() => { setWhere(where === "home" ? "now" : "home"); }} className="mb-7 flex items-center gap-3 rounded-full py-1 pr-3 text-left outline-none hover:bg-[#f8f8f8] focus:outline-none">
            <span className="grid size-10 place-items-center rounded-full bg-[#f0f7fe] text-[#2f6aa3]"><Icon name={where === "home" ? "home" : "pin"} size={18} /></span>
            <span className="text-[15px] font-semibold">{where === "home" ? "Near home" : "Near me now"}</span>
            <span className="text-[15px] text-[#8f9294]">{where === "home" ? "Chowning Place, Brooklyn" : "Union Square, Manhattan"}</span>
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 8l5 5 5-5" /></svg>
          </button>
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-[21px] font-medium leading-[28px]">Your benefits in {where === "home" ? "Chowning Place" : "Union Square"}</h1>
              <p className="mt-[7px] text-[15px] text-[#6b6b6b]">Curated by your concierge</p>
            </div>
            <div className="flex gap-3 py-[11px]">
              <RoundBtn icon="left" label="Previous benefit" onClick={() => slide(-1)} />
              <RoundBtn icon="right" label="Next benefit" onClick={() => slide(1)} />
            </div>
          </div>
          <div className="relative mt-1">
            <div ref={rail} className="no-scrollbar flex gap-[19px] overflow-x-auto pb-2 pr-20">
              {BENEFITS.map((b) => (
                <article key={b.title} className="relative flex h-[327px] w-[280px] shrink-0 flex-col overflow-hidden rounded-[32px] border border-[#dddfe1] bg-[#ffffff] shadow-[0_2px_4px_rgba(0,0,0,0.13)]">
                  <div className="h-[196px] p-[25px]">
                    <Icon name={b.icon} size={23} />
                    <div className="flex flex-col gap-2 py-[13px]">
                      <h3 className="text-[17px] font-medium leading-[24px]">{b.title}</h3>
                      <p className="text-[13px] leading-[18px] text-[#6b6b6b]">{b.body}</p>
                    </div>
                  </div>
                  <div className="h-[131px] w-full" style={{ background: b.tone }} />
                  <a href={"href" in b && b.href ? b.href : "#"} className="absolute bottom-[26px] right-[26px] flex h-8 items-center gap-1 rounded-full bg-[#ffffff] px-4 text-[11px] font-medium">View ↗</a>
                </article>
              ))}
            </div>
            <div className="pointer-events-none absolute right-0 top-0 h-full w-20 bg-gradient-to-r from-[#ffffff00] to-[#ffffff]" />
          </div>

          <section className="mt-9">
            <ExperienceFeed cat={cat} setCat={setCat} where={where} />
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
            <span className="absolute left-[150px] top-[52px] grid size-7 place-items-center rounded-full bg-[#4b78b8] text-white shadow"><Icon name="home" size={14} /></span>
          </div>
          <div className="relative flex h-[660px] flex-col rounded-b-[24px] rounded-t-[32px] border border-[#e2e4e6] bg-[#ffffff]">
            <div className="flex gap-2 p-4">
              <RoundBtn icon="expand" label="Expand concierge" href="/desktop/chat" />
              <RoundBtn icon="list" label="Your concierge settings" href="/desktop/concierge" />
            </div>
            <div className="mt-[150px] flex flex-col items-center px-4 text-center">
              <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
              <p className="mt-2 text-[17px] font-medium leading-[24px] text-[#000a14]">Welcome, Eileen</p>
              <p className="mt-1.5 w-[300px] text-[13px] leading-[18px] text-[#6b6b6b]">Your concierge handles payments, reservations, and trips around your home.</p>
              <p className="mt-1.5 text-[11px] text-[#989898]">Powered by Bilt&rsquo;s AI Concierge</p>
              <Link href="/desktop/onboarding" className="mt-3 text-[12.5px] font-medium underline underline-offset-4">New here? Tell your concierge what you like</Link>
            </div>
            <div className="absolute bottom-[78px] left-5 flex flex-col items-start gap-2">
              {CHIPS.map((c) => (
                <button key={c.text} onClick={() => go(c.q)} className={`flex h-[34px] items-center gap-2 rounded-full pl-4 pr-5 text-[13px] text-[#000a14] ${c.fresh ? "bg-[#99d5ff]" : "bg-[#f0f0f0]"}`}>
                  <Icon name={c.icon} size={15} /> {c.text}
                </button>
              ))}
            </div>
            <div className="absolute bottom-3 left-[7px] right-[7px]">
              <Composer value={draft} onChange={setDraft} onSend={() => draft.trim() && go(draft.trim())} />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
