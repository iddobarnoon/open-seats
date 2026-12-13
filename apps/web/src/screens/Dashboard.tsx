import { Link, useLocation, useNavigate } from "react-router"
import { useCallback, useEffect, useRef, useState } from "react"
import { useListings, useMe, useTimeZone } from "../api/queries.ts"
import { Composer, Icon, RoundBtn } from "../components/Shell.tsx"
import { AskBell, AskProvider, FadeRail, type AskCtx } from "../components/Ask.tsx"
import { ExperienceFeed } from "../components/ExperienceFeed.tsx"
import { LocationPicker, type Place } from "../components/LocationPicker.tsx"
import { Result } from "../shared.tsx"
import { points, dollars } from "../lib/format.ts"

const SERVICES = [
  { kicker: "Dining", title: "Book a Reservation", img: "url(/img/supper.webp) center/cover", href: "/chat?q=Book+a+Reservation" },
  { kicker: "Buy a Home", title: "Find the perfect home", img: "linear-gradient(135deg,#c9cfc2,#6f7a69)", href: "/chat?q=Find+the+perfect+home" },
];
const CHIPS = [
  { icon: "pharmacy", text: "Where's the closest Walgreens?" },
  { icon: "dumbbell", text: "Book a SoulCycle class" },
  { icon: "wallet", text: "Use my Bilt Cash before it expires" },
  { icon: "spark", text: "Last-minute seats tonight", fresh: true },
];

export function Dashboard() {
  const navigate = useNavigate()
  const {data} = useMe()
  const zone = useTimeZone()
  const listings = useListings("any", zone)
  const home = data?.profile?.homeNeighborhood ?? data?.member.homeNeighborhood ?? "New York"
  const [location, setPlace] = useState<Place | null>(null)
  const place = location ?? { id:"home", area:home, label:"Near home", short:home, icon:"home" }
  const [radius, setRadius] = useState(Infinity)
  const { hash, key } = useLocation()
  const areas = Array.from(new Set(listings.data?.map(l => l.neighborhood))).sort()
  const near = place.id === "home" ? "home" : place.id === "now" ? "you" : place.short
  const [draft, setDraft] = useState("")
  const [picking, setPicking] = useState(false)
  useEffect(() => {
    if (hash === "#location") setPicking(true)
    if (hash === "#explore" && listings.data) document.getElementById("explore")?.scrollIntoView()
  }, [hash, key, !!listings.data])
  const [ask, setAsk] = useState<AskCtx | null>(null)
  const [askKey, setAskKey] = useState(0)
  const closePicker = useCallback(() => setPicking(false), [])
  const rail = useRef<HTMLDivElement>(null)
  const go = (q: string, context = ask, send = false) => {
    const ctx = context?.kind === "listing" ? context.id : null
    const message = context && !ctx ? `${q} (about: ${context.title}, ${context.place})` : q
    const params = new URLSearchParams()
    if (ctx) params.set("ctx", ctx)
    if (!send && message) params.set("q", message)
    void navigate({pathname:"/chat",search:params.toString()}, {state:send ? {send:true, draft:message} : null})
  }
  const openAsk = (c: AskCtx) => {
    setPicking(false)
    if (!window.matchMedia("(min-width: 1024px)").matches) return go(c.kind === "listing" ? "" : "Show me some options", c)
    setAsk(c)
    setAskKey(k=>k+1)
  }
  const slide = (d: number) => rail.current?.scrollBy({ left: d * 300, behavior: "smooth" })
  const name = data?.profile?.displayName || data?.member.displayName
  const balance = data?.profile?.pointsBalance
  const cash = data?.profile?.biltCashCents
  const benefits = [
    { icon: "cal", title: "Your Rent Day picks are live", body: "This month’s picks near home, plus seats that opened this morning.", tone: "url(/img/supper.webp) center/cover", href: "/chat?q=What+are+my+Rent+Day+picks%3F" },
    { icon: "wallet", title: cash != null ? `${dollars(cash)} Bilt Cash` : "Use your Bilt Cash", body: balance != null ? `You also have ${points(balance)}. Find seats near home.` : "Connect your Bilt account to see your balance and discover seats near home.", tone: "url(/img/gig.webp) center/cover", href: data?.bilt.connected ? "/chat?q=Use+my+Bilt+Cash" : "/account" },
    { icon: "home", title: `New to ${place.short}?`, body: "A starter set of places your new neighbors go most.", tone: "url(/img/ramen.webp) center/cover", href: "/chat?q=New+here.+What+should+I+try%3F" },
  { icon: "bag", title: "Redeem points on purchases at Amazon.com", body: "Cover all or part of your purchases when you link your Amazon.com account.", tone: "linear-gradient(135deg,#d8c2a4,#9a7a57)" },
  { icon: "bed", title: "Unlock a $100 hotel credit", body: "Book a stay through the Bilt Travel Portal and redeem Bilt Cash for a $100 credit.", tone: "linear-gradient(135deg,#a9b6c4,#4c5a6b)" },
  { icon: "gift", title: "Redeem points for gift cards", body: "Turn the points you earn into gift cards at over a range of your favorite brands.", tone: "linear-gradient(135deg,#e5d6cf,#b08f86)" },
  { icon: "spark", title: "Last-minute seats near you", body: "Classes and workshops that just opened up tonight, from your concierge.", tone: "url(/img/pilates.webp) center/cover", href: "/chat?q=Any+last-minute+seats+tonight%3F" },
];
  return (
    <AskProvider value={openAsk}>
        <main className="min-w-0 flex-1 pb-16 px-4 md:pl-8 xl:pl-[60px] md:pr-6 pt-[30px]">

          <div id="location" className="relative mb-7 inline-block">
            <button onClick={() => setPicking(!picking)} aria-expanded={picking} className={`flex items-center gap-3 rounded-full py-1 pr-3 text-left outline-none transition-colors hover:bg-[#f8f8f8] focus:outline-none ${picking ? "bg-[#f8f8f8]" : ""}`}>
              <span className="grid size-10 place-items-center rounded-full bg-[#f0f7fe] text-[#2f6aa3]"><Icon name={place.icon} size={18} /></span>
              <span className="text-[15px] font-semibold">{place.label}</span>
              <span className="text-[15px] text-[#8f9294]">{place.area}{Number.isFinite(radius) ? ` · within ${radius} mi` : ""}</span>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className={`transition-transform duration-200 ${picking ? "rotate-180" : ""}`}><path d="M5 8l5 5 5-5" /></svg>
            </button>
            {picking && <LocationPicker home={home} place={place} areas={areas} onPlace={setPlace} radius={radius} onRadius={setRadius} onClose={closePicker} />}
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
              {benefits.map((b) => (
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
                  <Link to={b.href ?? `/chat?q=${encodeURIComponent(b.title)}`} className="absolute bottom-[26px] right-[26px] flex h-8 items-center gap-1 rounded-full bg-[#ffffff] px-4 text-[11px] font-medium">View ↗</Link>
                </article>
              ))}
            </FadeRail>
          </div>

          <section className="mt-9">
            <Result query={listings}>{rows => <ExperienceFeed near={near} listings={rows} place={place} radius={radius} />}</Result>
          </section>

          <section className="mt-12 max-w-[643px] py-5">
            <h2 className="text-[17px] font-medium leading-[24px]">Concierge services</h2>
            <p className="mt-1 text-[15px] leading-[20px] text-[#6b6b6b]">Earn rewards and have your concierge book your next reservation, fitness class, and more.</p>
            <div className="mt-[15px] flex flex-col gap-3">
              {SERVICES.map((s) => (
                <Link key={s.title} to={s.href} className="flex h-[81px] items-center gap-5 overflow-hidden rounded-[23px] border border-[#e9ebee] bg-[#f8f8f8] pr-5 transition-colors hover:bg-[#f0f0f0]">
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

        <aside className="sticky top-0 hidden lg:flex h-dvh w-[343px] shrink-0 flex-col gap-3 self-start pr-[13px] pt-[13px]">
          <div className="relative h-[153px] overflow-hidden rounded-[31px] border border-[#dfe1e2] bg-[#f8f8f8]">
            <svg viewBox="0 0 330 153" className="absolute inset-0 h-full w-full" fill="none" stroke="#fff" strokeWidth="5"><path d="M-10 40 340 110M60-10 120 170M200-10 170 170M-10 120 140 20M240 0l60 160" /></svg>
            <span className="absolute left-[150px] top-[52px] grid size-7 place-items-center rounded-full bg-[#4b78b8] text-white shadow"><Icon name={place.icon} size={14} /></span>
          </div>
          <div className="relative flex min-h-0 h-[660px] flex-col rounded-b-[24px] rounded-t-[32px] border border-[#e2e4e6] bg-[#ffffff]">
            <div className="flex gap-2 p-4">
              <RoundBtn icon="expand" label="Expand concierge" href="/chat" />
              <RoundBtn icon="list" label="Your concierge settings" href="/concierge" />
            </div>
            {ask ? (

              <div key={askKey} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-5 animate-[os-ask-in_.35s_cubic-bezier(0.32,0.72,0,1)]">
                <p className="mt-auto text-[12px] font-medium uppercase tracking-[0.08em] text-[#989898]">Ask about this</p>
                <p className="mt-1 text-[17px] font-medium leading-[24px]">{ask.title}</p>
                <p className="mt-0.5 text-[13px] text-[#6b6b6b]">{ask.kind === "listing" ? "Your concierge can answer, compare, or hold seats." : "Refine it in plain words, or start from one of these."}</p>
                <div className="mt-4 flex flex-col items-start gap-2">
                  {ask.prompts.map((q, i) => (
                    <button key={q} onClick={() => go(q, ask, true)} style={{ animationDelay: `${80 + i * 50}ms` }} className="flex min-h-[34px] items-center gap-2 rounded-full bg-[#f0f0f0] text-left pl-4 pr-5 text-[13px] text-[#000a14] opacity-0 animate-[os-ask-in_.3s_ease-out_forwards] hover:bg-[#e6e6e6]">
                      <Icon name="spark" size={14} /> {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                <div className="my-auto flex flex-col items-center px-4 text-center">
                  <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
                  <p className="mt-2 text-[17px] font-medium leading-[24px] text-[#000a14]">Welcome{name && name !== "Bilt member" ? `, ${name.split(" ")[0]}` : ""}</p>
                  <p className="mt-1.5 w-[300px] text-[13px] leading-[18px] text-[#6b6b6b]">Your concierge handles payments, reservations, and trips around your home.</p>
                  <p className="mt-1.5 text-[11px] text-[#989898]">Powered by Bilt&rsquo;s AI Concierge</p>
                  <p className="mt-3 flex items-center gap-1.5 text-[12px] text-[#6b6b6b]">Tap <span className="grid size-5 place-items-center rounded-full bg-[#f0f0f0]"><Icon name="bell" size={11} /></span> on anything to ask about it</p>
                  <Link to="/onboarding" className="mt-2 text-[12.5px] font-medium underline underline-offset-4">New here? Tell your concierge what you like</Link>
                </div>
                <div className="mx-5 mb-4 mt-5 flex flex-col items-start gap-2">
                  {CHIPS.map((c) => (
                    <button key={c.text} onClick={() => go(c.text, null, true)} className={`flex h-[34px] items-center gap-2 rounded-full pl-4 pr-5 text-[13px] text-[#000a14] ${c.fresh ? "bg-[#99d5ff]" : "bg-[#f0f0f0]"}`}>
                      <Icon name={c.icon} size={15} /> {c.text}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div key={`c${askKey}`} className={`mx-[7px] mb-3 rounded-[29px] ${ask ? "animate-[os-ring_.8s_ease-out]" : ""}`}>
              <Composer value={draft} onChange={setDraft} onSend={() => draft.trim() && go(draft.trim(), ask, true)} context={ask} onClearContext={() => setAsk(null)} />
            </div>
          </div>
        </aside>
    </AskProvider>
  )
}
