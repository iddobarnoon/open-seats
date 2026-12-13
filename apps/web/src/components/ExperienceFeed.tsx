import { Link } from "react-router"
import { useRef, useState } from "react"
import { useMe, useTimeZone } from "../api/queries.ts"
import type { Listing } from "../api/types.ts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useApi } from "../api/context.tsx"
import { keys } from "../api/queries.ts"
import type { Member, MeView } from "../api/types.ts"
import { Art, Notice } from "../shared.tsx"
import { useNow } from "../lib/clock.ts"
import { matchesInterests, fitsSchedule, listingImage, milesFrom } from "../lib/discovery.ts"
import { formatWhen, toMillis, dayLabel } from "../lib/time.ts"
import { points, dollars, seatsLeft } from "../lib/format.ts"
import type { Place } from "./LocationPicker.tsx"
import { PledgeCard } from "./PledgeCard.tsx"
import { RoundBtn } from "./Shell.tsx"
import { AskBell, FadeRail } from "./Ask.tsx"

const CATS: { key: string; label: string; glyph: string; tint: string; match: (l: Listing, now: number, zone: string) => boolean }[] = [
  { key: "tonight", label: "Tonight", glyph: "🌙", tint: "radial-gradient(circle at 50% 35%,#eef0fa,#dfe3f3)", match: (l, now, zone) => dayLabel(toMillis(l.startsAt), now, zone) === "Tonight" },
  { key: "make", label: "Make", glyph: "🏺", tint: "radial-gradient(circle at 50% 35%,#faf3ea,#efe2d0)", match: (l) => ["pottery", "tufting", "art", "craft", "cooking"].includes(l.category) },
  { key: "move", label: "Move", glyph: "🧘", tint: "radial-gradient(circle at 50% 35%,#f1f6ee,#e0eadb)", match: (l) => ["fitness", "dance"].includes(l.category) },
  { key: "unwind", label: "Wind down", glyph: "🧖", tint: "radial-gradient(circle at 50% 35%,#fbf1ec,#f1dfd5)", match: (l) => l.category === "wellness" },
  { key: "shows", label: "Shows", glyph: "🎸", tint: "radial-gradient(circle at 50% 35%,#f8eef6,#ecdbe8)", match: (l) => ["music", "comedy", "talk", "theater"].includes(l.category) },
  { key: "eat", label: "Eat together", glyph: "🍝", tint: "radial-gradient(circle at 50% 35%,#fdf4e6,#f4e3c8)", match: (l) => ["social", "cooking"].includes(l.category) },
  { key: "free", label: "Free", glyph: "🎟️", tint: "radial-gradient(circle at 50% 35%,#eef7fc,#d9ecf7)", match: (l) => l.openSeatPriceCents === 0 },
];

function Card({ l, fav, onSave, miles, tag, tone }: { miles:number; tag:string; tone:string; l: Listing; fav: boolean; onSave: () => void }) {
  const zone = useTimeZone()
  const now = useNow()
  const image = listingImage(l)
  const tagCls = tone === "gold" ? "bg-[#f6efe2] text-[#5e4100]" : tone === "sky" ? "bg-[#99d5ff] text-[#000a14]" : "bg-white text-[#000a14]"
  return (
    <article className="flex w-[min(330px,82vw)] shrink-0 snap-start flex-col overflow-hidden rounded-[20px] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06),0_0_0_1px_#eceff1]">
      <div className="relative m-1.5 h-[176px] overflow-hidden rounded-[16px]">
        <Link to={`/listing/${l.id}`} aria-label={l.title}><Art listing={l} small /></Link>
        {tag && <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[13px] font-medium ${tagCls} pointer-events-none`}>{tag}</span>}
        {l.seatsLeft !== null && l.seatsLeft <= 3 && <span className="absolute right-3 top-3 rounded-full bg-[#99d5ff] px-3 py-1 text-[12px] font-medium">{seatsLeft(l.seatsLeft)}</span>}
        <span className="absolute bottom-3 left-3 grid size-11 place-items-center rounded-full bg-white text-[13px] font-semibold shadow-[0_2px_6px_rgba(0,0,0,0.15)]">{l.merchantName.split(" ").filter((w) => /^[A-Za-z0-9]/.test(w)).map((w) => w[0]).join("").slice(0, 2)}</span>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-2 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><p className="truncate text-[16px] font-medium">{l.merchantName} · {l.neighborhood}</p><p className="truncate text-[14px] text-[#000a14]">{l.title}</p></div>
          <div className="-mr-1 flex shrink-0 items-center gap-1">
            <button onClick={onSave} aria-label={fav ? "Unsave" : "Save"} aria-pressed={fav} className={`grid size-8 place-items-center rounded-full transition-[color,transform] hover:bg-[#f5f5f5] active:scale-90 ${fav ? "text-[#e0483e]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}>
              <svg viewBox="0 0 24 24" width="19" height="19" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={fav ? "animate-[pop_.3s_ease-out]" : ""}><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
            </button>
            <AskBell ctx={{ kind: "listing", id: l.id, title: l.title, place: `${l.merchantName} · ${l.neighborhood}`, ...(image ? {img:image} : {bg:"#efe6da",glyph:"🎟️"}), prompts: ["Hold 2 seats for me", "Is it good for a first-timer?", "Find something similar but cheaper", "What else is near there after?"] }} />
          </div>
        </div>
        <p className="mt-1 text-[13.5px] text-[#6b6b6b]">{formatWhen(toMillis(l.startsAt),now,zone)} <span className="mx-1.5 text-[#d0d3d6]">|</span> {Number.isFinite(miles) ? miles === 0 ? l.neighborhood : `~${miles.toFixed(1)} mi` : l.neighborhood}</p>
      </div>
      <div className="mx-4 border-t border-dashed border-[#e1e4e6]" />
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-[12.5px] text-[#6b6b6b]">{l.pointsPrice ? `or ${points(l.pointsPrice)}` : "Free entry"}</span>
        <span className="flex items-baseline gap-2">{l.discountPct > 0 && <span className="text-[14px] text-[#8f9294] line-through">{dollars(l.listPriceCents)}</span>}<span className="text-[18px] font-semibold">{l.openSeatPriceCents ? dollars(l.openSeatPriceCents) : "Free"}</span></span>
      </div>
      <Link to={`/listing/${l.id}`} className="mx-4 mb-4 grid h-10 place-items-center rounded-full bg-[#000a14] text-[14px] font-medium text-white">Hold a seat</Link>
    </article>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section className="mt-9">
      <div className="flex items-end justify-between">
        <div><h2 className="text-[21px] font-medium leading-[28px]">{title}</h2>{sub && <p className="mt-0.5 text-[14px] text-[#6b6b6b]">{sub}</p>}</div>
        <div className="flex gap-2">
          <AskBell size={40} ctx={{ kind: "row", title, place: sub ?? "From your feed", glyph: "✨", bg: "#f0f7fe", prompts: ["Only show me what starts after 7 PM", "Narrow this to under $40", "Which of these would you pick for me?"] }} />
          <RoundBtn icon="left" label="Scroll left" size={40} onClick={() => ref.current?.scrollBy({ left: -360, behavior: "smooth" })} /><RoundBtn icon="right" label="Scroll right" size={40} onClick={() => ref.current?.scrollBy({ left: 360, behavior: "smooth" })} />
        </div>
      </div>
      <FadeRail railRef={ref} className="-mx-1 mt-4 flex snap-x gap-4 px-1 pb-2">{children}</FadeRail>
    </section>
  );
}

export function ExperienceFeed({ listings, near, place, radius }: { radius: number; place: Place; listings: readonly Listing[]; near: string }) {
  const [cat, setCat] = useState<string | null>(null)
  const {data} = useMe()
  const member = data?.member
  const now = useNow()
  const zone = useTimeZone()
  const client = useQueryClient()
  const api = useApi()
  const save = useMutation({
    mutationFn: (saved: Member["saved"]) => api.me.update({saved}),
    onSuccess: async updated => {
      await client.cancelQueries({queryKey:keys.me})
      client.setQueryData<MeView>(keys.me, old => old && {...old, member:updated})
    }
  })
  const saved = member?.saved ?? {listings:[], pledges:[]}
  const toggle = (id: Listing["id"]) => {
    if (save.isPending) return
    const listings = saved.listings.includes(id) ? saved.listings.filter(x => x !== id) : [...saved.listings, id]
    save.mutate({...saved, listings})
  }
  const pledge = (key:string) => {
    if (save.isPending) return
    const pledges = saved.pledges.includes(key) ? saved.pledges.filter(x => x !== key) : [...saved.pledges,key]
    save.mutate({...saved, pledges})
  }
  const active = CATS.find(c => c.key === cat)
  const distance = (l: Listing) => milesFrom(place.coords ?? place.short,l.neighborhood)
  const pool = listings.filter(l => toMillis(l.startsAt) > now && distance(l) <= radius && (!active || active.match(l,now,zone)))
  const score = (l: Listing) => {
    const prefs = member?.preferences
    if (prefs?.less && matchesInterests(l, prefs.less)) return -1
    return Number(l.source === "partner") + (prefs && member && matchesInterests(l,member.interests) && fitsSchedule(l,prefs,zone) ? 2 : 0)
  }
  const top = [...pool].sort((a,b) => score(b) - score(a) || distance(a) - distance(b))
  const soon = pool.filter(l => toMillis(l.startsAt) - now < 12 * 3600000)
  const later = pool.filter(l => !soon.includes(l))
  const cash = data?.profile?.biltCashCents ?? 0
  const covered = pool.filter(l => l.openSeatPriceCents > 0 && l.openSeatPriceCents <= cash)
  const cards = (rows: Listing[], tone = "white") => rows.map((l,i) => {
    const tag = tone === "gold" ? l.seatsLeft != null ? `${l.seatsLeft} left` : "Tonight" :
      tone === "sky" ? "Fully covered" : i === 0 && tone === "white" ? "Top pick" : l.source === "partner" ? "Bilt partner" : ""
    return <Card key={l.id} l={l} miles={distance(l)} tag={tag} tone={tone} fav={saved.listings.includes(l.id)} onSave={() => toggle(l.id)} />
  })
  return (
    <div id="explore">
      <Notice error={save.error} />
      <h2 className="text-[21px] font-medium leading-[28px]">Explore near {near}</h2>
      <p className="mt-[7px] text-[15px] text-[#6b6b6b]">Classes, workshops and nights out with open seats</p>
      <FadeRail className="-mx-1.5 mt-4 flex gap-5 px-1.5 pb-1 pt-2">
        {CATS.map((c) => {
          const on = cat === c.key;
          return (
            <div key={c.key} className="group relative flex w-[92px] shrink-0 flex-col items-center">
              <button aria-pressed={on} onClick={() => setCat(on ? null : c.key)} className="flex flex-col items-center gap-2.5 outline-none focus:outline-none">
                <span className={`relative grid size-[84px] place-items-center rounded-full transition-all duration-200 ${on ? "ring-[3px] ring-[#99d5ff] ring-offset-[3px]" : cat ? "opacity-50 group-hover:opacity-100" : ""}`} style={{ background: c.tint }}>
                  <span className="select-none text-[46px] leading-none drop-shadow-[0_6px_6px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-out group-hover:-translate-y-0.5 group-hover:scale-110">{c.glyph}</span>
                </span>
                <span className={`text-[14px] ${on ? "font-semibold" : "font-medium"}`}>{c.label}</span>
              </button>
              <AskBell size={28} tone="white" className="absolute right-0 top-0 scale-75 opacity-0 transition-[opacity,transform] duration-200 group-hover:scale-100 group-hover:opacity-100 focus-visible:opacity-100" ctx={{ kind: "category", id: c.key, title: c.label, place: `Near ${near}`, glyph: c.glyph, bg: c.tint, prompts: [`What's the best ${c.label.toLowerCase()} pick tonight?`, "Something I can do solo", "Under $40, within a mile"] }} />
            </div>
          );
        })}
      </FadeRail>
      {active && <p className="mt-4 text-[14px] text-[#6b6b6b]">Showing {active.label.toLowerCase()} near {near}. <button onClick={() => setCat(null)} className="font-medium text-[#000a14] underline underline-offset-4">Show everything</button></p>}

      {top.length > 0 && <Row title="Top picks near you" sub="Bilt partners first">{cards(top)}</Row>}
      {soon.length > 0 && <Row title="Save before it's too late" sub="Starting in the next few hours">{cards(soon,"gold")}</Row>}
      {covered.length > 0 && <Row title="Covered by your Bilt Cash" sub={`${dollars(cash)} available`}>{cards(covered, "sky")}</Row>}
      {!cat && (
        <Row title="Opens if neighbors want it" sub="Partners add these once enough people commit">
          <div className="w-[300px] shrink-0"><PledgeCard joined={saved.pledges} onToggle={pledge} studio="Kiln & Co." cls="Thursday 7 PM wheel throwing" when="Greenpoint · weekly" have={5} need={8} tone="linear-gradient(135deg,#d9c3a5,#8a6a48)" /></div>
          <div className="w-[300px] shrink-0"><PledgeCard joined={saved.pledges} onToggle={pledge} studio="Loop Studio" cls="Sunday morning tufting" when="Bushwick · twice a month" have={3} need={6} tone="linear-gradient(135deg,#e7c6d7,#a46a8a)" /></div>
          <div className="w-[300px] shrink-0"><PledgeCard joined={saved.pledges} onToggle={pledge} studio="Casa Ritmo" cls="Bachata for two, Fridays" when="Harlem · weekly" have={9} need={10} tone="linear-gradient(135deg,#f0a58e,#b5482c)" /></div>
        </Row>
      )}
      {later.length > 0 && <Row title="Coming up this week">{cards(later,"later")}</Row>}
      {pool.length === 0 && <p className="mt-10 text-[15px] text-ink-2">Nothing here yet. <Link className="underline underline-offset-4" to="/concierge">Ask your concierge to watch for it.</Link></p>}
    </div>
  )
}
