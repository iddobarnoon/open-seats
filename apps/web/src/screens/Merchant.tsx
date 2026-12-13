import { Link, useLocation, useNavigate } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useApi } from "../api/context.tsx"
import { useTimeZone, useMerchantListings, keys } from "../api/queries.ts"
import { atLocalTime, toMillis } from "../lib/time.ts"
import { nowMs } from "../lib/clock.ts"
import { Notice } from "../shared.tsx"
import { InventoryTools } from "../merchant/InventoryTools.tsx"
import { useMemo, useState } from "react";
import { Icon, RoundBtn, Wordmark } from "../components/Shell.tsx";
import { MerchantChat, useMerchantChat, type Studio } from "../merchant/Chat.tsx";
import { BUILDINGS, DAYS, DEMAND, GUESTS, HEAT, PARTNERS, PLEDGE_GOAL, ROSTER, SALES, SLOTS, START, WAITING, initials, osPrice, type Cls, type Guest, type Seat } from "../merchant/data.ts";

/* Merchant side · Open Seats inside Neighborhood OS (Kaya, Dec 12: "we need to make an entirely brand-new interface
   for the merchant side because that doesn't currently exist ... with Neighborhood OS you can see profiles of people
   all aggregated into one thing, and I think we should use that"). Round 2 (Kaya, Dec 12: "can we build this out a bit
   more like the other pages please and there should be a chat"): every sidebar section is a working view, and a
   concierge chat sits on the right like the member dashboard's panel. It expands to a full chat and acts on the page.
   Pricing borrows ClassPass SmartRate's safety rails (a floor the studio sets, only leftover seats) but keeps them
   visible. Guest profiles show activity at this studio only; members' watches are totals only. Sample data only. */

const GOLD = "#8d6100";
type View = "today" | "desk" | "seats" | "guests" | "campaigns" | "neighborhood" | "settings";
const NAV: [View, string, string][] = [["today", "cal", "Today"], ["desk", "bag", "Front desk"], ["seats", "spark", "Open Seats"], ["guests", "home", "Guests"], ["campaigns", "rewards", "Campaigns"], ["neighborhood", "map", "Neighborhood"], ["settings", "list", "Settings"]];

const Eyebrow = ({ children }: { children: React.ReactNode }) => <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-[#6b6b6b]">{children}</p>;
const G = ({ children }: { children: React.ReactNode }) => <span style={{ color: GOLD }}>{children}</span>;
const Card = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <section className={`rounded-[24px] border border-[#e7e7e7] p-6 ${className}`}>{children}</section>;
/* Parts Neighborhood OS already offers (merged profiles, campaigns, building targeting, connected systems), labeled so
   the demo shows what Open Seats adds on top instead of rebuilding Bilt's product. */
const NOS = () => <span className="inline-flex shrink-0 items-center rounded-full bg-[#f0f0f0] px-2.5 py-1 align-middle font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#6b6b6b]">Neighborhood OS today</span>;
const H2 = ({ children, sub }: { children: React.ReactNode; sub?: string }) => <div><h2 className="text-[18px] font-medium">{children}</h2>{sub && <p className="mt-1 text-[13px] text-[#6b6b6b]">{sub}</p>}</div>;

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${on ? "bg-[#000a14]" : "bg-[#d9d9d9]"}`}>
      <span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}
function Bell({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Ask the concierge about this class" title="Ask the concierge about this class" className={`grid size-8 shrink-0 place-items-center rounded-full ${on ? "bg-[#99d5ff]" : "bg-[#f0f0f0] hover:bg-[#e6e6e6]"}`}>
      <svg viewBox="0 0 20 20" width="15" height="15" fill="currentColor"><path d="M10 4.5a6 6 0 0 0-6 6V13h12v-2.5a6 6 0 0 0-6-6ZM3 14h14v1.5H3zM9 3h2v1.5H9z" /></svg>
    </button>
  );
}
function Header({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div>
      <Eyebrow>{eyebrow}</Eyebrow>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <h1 className="max-w-[640px] text-[36px] font-medium leading-[1.08] tracking-[-0.02em]">{title}</h1>
        {sub && <p className="max-w-[320px] text-[14px] text-[#6b6b6b]">{sub}</p>}
      </div>
    </div>
  );
}

export function Merchant() {
  const {hash} = useLocation()
  const navigate = useNavigate()
  const tools = hash === "#inventory" ? "inventory" : hash === "#release" ? "release" : hash === "#sources" ? "sources" : null
  const [view, setView] = useState<View>("today");
  const [schedule, setClasses] = useState<Cls[]>(START)
  const api = useApi()
  const cache = useQueryClient()
  const zone = useTimeZone()
  const inventory = useMerchantListings()
  const released = (c: Cls) => inventory.data?.find(l => l.merchantName === "Kiln & Co." && l.title === c.name && toMillis(l.startsAt) > nowMs() && l.status !== "expired")
  const classes = schedule.map(c => ({...c, release: released(c)?.status === "open"}))
  const [floor, setFloor] = useState(28);
  const [hours, setHours] = useState(3);
  const [maxSeats, setMaxSeats] = useState(4);
  const [bonus, setBonus] = useState(true);
  const [perk, setPerk] = useState(true);
  const [rentDay, setRentDay] = useState(false);
  const [profile, setProfile] = useState<Guest | null>(null);
  const [boosted, setBoosted] = useState<string[]>([]);
  const [added, setAdded] = useState(false);
  const [perks, setPerks] = useState<string[]>([]);
  const [filter, setFilter] = useState("All");
  const [chatMode, setChatMode] = useState<"panel" | "full" | "closed">("panel");
  const [roster, setRoster] = useState<Seat[]>(ROSTER);
  const [deskCls, setDeskCls] = useState("c2");
  const [autoRe, setAutoRe] = useState(true);
  const [neighborsFirst, setNeighborsFirst] = useState(true);
  const [guard, setGuard] = useState(true);
  const [textApprove, setTextApprove] = useState(true);
  const [events, setEvents] = useState<{ id: string; text: string; undo?: string }[]>([]);
  const [recap, setRecap] = useState(false);
  const [proposed, setProposed] = useState<string[]>([]);
  const clsName = (id: string) => classes.find((c) => c.id === id)?.name ?? "";
  /* Re-release (B11): a cancellation or no-show frees a seat; with the rule on it goes straight to members watching. */
  const freeSeat = (r: Seat, why: "cancelled" | "noshow") => {
    setRoster((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: why } : x)));
    setClasses((cs) => cs.map((c) => (c.id === r.cls ? { ...c, booked: Math.max(0, c.booked - 1) } : c)));
    const what = why === "cancelled" ? `${r.n} cancelled ${clsName(r.cls)}` : `${r.n} didn't show for ${clsName(r.cls)}`;
    setEvents((e) => [{ id: r.id, text: autoRe ? `${what}. Seat re-released to 6 members watching nearby.` : `${what}. Seat is open. Auto re-release is off.`, undo: r.id }, ...e]);
  };
  const undoFree = (id: string) => {
    const r = roster.find((x) => x.id === id);
    if (!r) return;
    setRoster((rs) => rs.map((x) => (x.id === id ? { ...x, status: "booked" } : x)));
    setClasses((cs) => cs.map((c) => (c.id === r.cls ? { ...c, booked: c.booked + 1 } : c)));
    setEvents((e) => e.filter((x) => x.id !== id));
  };
  const chat = useMerchantChat();

  /* The handshake: a release is held for neighbors whose hold rules fit, and each approves before paying (Kaya, Dec
     12: "not fully automonous boking should be allowed"). Outcomes are simulated. */
  const [pledge, setPledge] = useState<number | null>(null);
  const publish = useMutation({
    mutationFn: (c: Cls) => {
      const existing = released(c)
      if (existing) return api.merchant.updateListing(existing.id, { status: c.release ? "hidden" : "open" })
      const now = nowMs()
      const hour = Number(c.time.split(":")[0]) + 12
      const today = atLocalTime(now,zone,0,hour,30)
      return api.merchant.release({
        title:c.name, merchantName:"Kiln & Co.", neighborhood:"Greenpoint", category:"pottery",
        description: c.name + " at Kiln & Co.", capacity:c.cap, seatsLeft:Math.min(maxSeats,c.cap-c.booked),
        listPriceCents:c.price * 100, startsAt:toMillis(today) > now ? today : atLocalTime(now,zone,1,hour,30)
      })
    },
    onSuccess: async l => {
      cache.setQueryData(keys.listing(l.id), l)
      setEvents(rows => [{id:crypto.randomUUID(), text:`${l.title} · ${l.status.replace("_"," ")} · ${l.seatsLeft} seats left`}, ...rows])
      await Promise.all([cache.invalidateQueries({queryKey:keys.merchantListings}),cache.invalidateQueries({queryKey:keys.listings})])
    }
  })
  const toggle = (id:string) => {
    const c = classes.find(c=>c.id === id)
    if (c && c.booked < c.cap && inventory.data && !publish.isPending) publish.mutate(c)
  }
  const release = (id:string) => {
    if (!classes.find(c=>c.id === id)?.release) toggle(id)
  }
  const startPledge = () => {
    if (pledge !== null) return;
    setPledge(3);
    [4, 5, 6, 7, 8].forEach((v, i) => setTimeout(() => {
      setPledge(v);
      if (v >= PLEDGE_GOAL) { setAdded(true); setEvents((e) => [{ id: "pledge", text: `${PLEDGE_GOAL} neighbors committed. Thursday 7 PM wheel throwing is on, and each of them gets a hold to approve.` }, ...e]); }
    }, 700 * (i + 1)));
  };
  const studio: Studio = { classes, floor, maxSeats, guests: GUESTS, perks, added, neighborsFirst, guard, pledge, startPledge, release, sendPerk: (n) => setPerks((p) => [...p, n]), addClass: () => setAdded(true), openGuest: setProfile };
  const ask = (id: string) => { chat.setCtx(chat.ctx === id ? null : id); if (chatMode !== "full") setChatMode("panel"); };
  const askText = (q: string) => { chat.setCtx(null); chat.send(q); if (chatMode === "closed") setChatMode("panel"); };

  const stats = useMemo(() => {
    const released = classes.filter((c) => c.release).reduce((s, c) => s + Math.min(maxSeats, c.cap - c.booked), 0);
    return { released, recovered: 1240 + released * Math.max(floor, 32), filled: 31 + released, fresh: 58 };
  }, [classes, maxSeats, floor]);
  const tonight = GUESTS.filter((g) => g.cls);
  const slow = [...classes].sort((a, b) => a.booked / a.cap - b.booked / b.cap)[0];
  if (!slow) return null

  /* ---------- shared blocks ---------- */
  const Stats = () => (
    <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
      {[[String(stats.filled), "Seats filled this week"], [`$${stats.recovered.toLocaleString()}`, "Revenue recovered"], [`${stats.fresh}%`, "First-time guests"], [`$${floor}`, "Your floor, never undercut"]].map(([v, l]) => (
        <div key={l} className="rounded-[20px] bg-[#f8f8f8] p-5"><p className="text-[28px] font-medium tracking-[-0.02em]">{v}</p><p className="mt-1 text-[13px] text-[#6b6b6b]">{l}</p></div>
      ))}
    </div>
  );

  const Classes = () => (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <H2>Tonight&rsquo;s classes</H2>
        <Link to="#inventory" className="rounded-full bg-[#f0f0f0] px-3 py-1 text-[12px]">Manage inventory →</Link>
      </div>
      <div className="mt-4 flex flex-col">
        {classes.map((c) => {
          const open = c.cap - c.booked;
          const rel = c.release ? released(c)?.seatsLeft ?? 0 : 0;
          return (
            <div key={c.id} className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-[#f0f0f0] py-4 first:border-t-0 @2xl:grid-cols-[72px_minmax(0,1fr)_150px_auto]">
              <span className="text-[14px] font-medium">{c.time}</span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium">{c.name}</p>
                <p className="text-[12.5px] text-[#6b6b6b]">${c.price} direct · {open} open{c.release ? <> · <G>${(released(c)?.openSeatPriceCents ?? 0) / 100} on Open Seats</G></> : ""}</p>
                {open > 0 && <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#24435c]"><span className="size-1.5 rounded-full bg-[#2f6aa3]" />{WAITING[c.id]?.n ?? 0} neighbors waiting · {WAITING[c.id]?.atFloor ?? 0} at ${osPrice(c, floor)}+</p>}
              </div>
              <div className="col-span-3 row-start-2 @2xl:col-span-1 @2xl:row-start-auto">
                <div className="flex h-2 overflow-hidden rounded-full bg-[#f0f0f0]">
                  <span className="bg-[#000a14]" style={{ width: `${(c.booked / c.cap) * 100}%` }} />
                  <span style={{ width: `${(rel / c.cap) * 100}%`, background: GOLD, opacity: 0.55 }} />
                </div>
                <p className="mt-1.5 text-[12px] text-[#6b6b6b]">{c.booked}/{c.cap} booked{rel ? <> · <G>{rel} released</G></> : ""}</p>
              </div>
              <div className="col-start-3 row-start-1 flex items-center gap-2 @2xl:col-start-auto @2xl:row-start-auto"><Bell on={chat.ctx === c.id} onClick={() => ask(c.id)} /><Toggle on={c.release} onClick={() => toggle(c.id)} /></div>
            </div>
          );
        })}
        {added && (
          <div className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-4 border-t border-[#f0f0f0] py-4 @2xl:grid-cols-[72px_minmax(0,1fr)_auto]">
            <span className="text-[14px] font-medium">Thu 7 PM</span>
            <div><p className="text-[15px] font-medium">Wheel throwing · new weekly slot</p><p className="text-[12.5px] text-[#6b6b6b]">{pledge !== null && pledge >= PLEDGE_GOAL ? `Opened because ${PLEDGE_GOAL} neighbors committed. Each gets a hold to approve` : "Draft · 38 watching members will be told first"}</p></div>
            <span className="rounded-full px-3 py-1 text-[12px] font-medium" style={pledge !== null && pledge >= PLEDGE_GOAL ? { color: "#1f6b3d", border: "1.5px solid #cfe6d8" } : { color: GOLD, border: "1.5px solid #e0ccac" }}>{pledge !== null && pledge >= PLEDGE_GOAL ? "On" : "Draft"}</span>
          </div>
        )}
      </div>
    </Card>
  );

  const Demand = () => (
    <section className="rounded-[24px] bg-white p-6 shadow-[0_10px_40px_rgba(0,0,0,0.08)] ring-1 ring-[#f0f0f0]">
      <p className="flex items-center gap-1.5 text-[12px] font-medium" style={{ color: GOLD }}><Icon name="spark" size={13} />From your Concierge</p>
      <p className="mt-3 text-[17px] leading-[1.45]"><G>38 Bilt members</G> within a mile are watching for <G>pottery on Thursday evenings</G>, most under $70.</p>
      <p className="mt-4 text-[17px] leading-[1.45]">Last month, Open Seats guests spent <G>$1,880</G> at Kiln &amp; Co., and <G>41%</G> came back at full price.</p>
      <p className="mt-4 text-[12.5px] text-[#6b6b6b]">Totals only. Members&rsquo; watches are never shown to you one by one.</p>
      {pledge === null ? (
        <button onClick={startPledge} className="mt-5 h-11 w-full rounded-full bg-[#000a14] text-[14px] font-medium text-white">Open Thursday 7 PM if {PLEDGE_GOAL} commit</button>
      ) : (
        <div className="mt-5">
          <div className="flex justify-between text-[13px]"><span className="font-medium">{pledge >= PLEDGE_GOAL ? "Class is on" : "Neighbors committing"}</span><span>{pledge} of {PLEDGE_GOAL}</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#f0f0f0]"><div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, (pledge / PLEDGE_GOAL) * 100)}%`, background: pledge >= PLEDGE_GOAL ? "#1f8a4c" : GOLD }} /></div>
          <p className="mt-2 text-[12.5px] text-[#6b6b6b]">{pledge >= PLEDGE_GOAL ? "Added to your schedule. Each neighbor gets a hold to approve." : "Nobody pays unless it opens. You don’t book an instructor until it does."}</p>
        </div>
      )}
    </section>
  );

  const Rules = () => (
    <Card>
      <H2 sub="Set once. Open Seats runs on its own.">Your rules</H2>
      <div className="mt-4 flex flex-col text-[14px]">
        <label className="flex items-center justify-between border-t border-[#f0f0f0] py-3 first:border-t-0">Never below
          <span className="flex items-center gap-1 rounded-full bg-[#f0f0f0] px-3 py-1.5">$<input type="number" value={floor} onChange={(e) => setFloor(+e.target.value)} className="w-10 bg-transparent text-right outline-none" /> / seat</span></label>
        <label className="flex items-center justify-between border-t border-[#f0f0f0] py-3">Release seats
          <select value={hours} onChange={(e) => setHours(+e.target.value)} className="rounded-full bg-[#f0f0f0] px-3 py-1.5 outline-none">{[1, 2, 3, 6, 24].map((h) => <option key={h} value={h}>{h}h before</option>)}</select></label>
        <label className="flex items-center justify-between border-t border-[#f0f0f0] py-3">Max per class
          <select value={maxSeats} onChange={(e) => setMaxSeats(+e.target.value)} className="rounded-full bg-[#f0f0f0] px-3 py-1.5 outline-none">{[2, 3, 4, 6].map((n) => <option key={n} value={n}>{n} seats</option>)}</select></label>
        <div className="flex items-center justify-between border-t border-[#f0f0f0] py-3">Bilt Cash bonus on slow slots<Toggle on={bonus} onClick={() => setBonus(!bonus)} /></div>
        <div className="flex items-center justify-between gap-4 border-t border-[#f0f0f0] py-3"><span>Neighbors first<span className="block text-[12.5px] text-[#6b6b6b]">Buildings within half a mile get a 20 min head start</span></span><Toggle on={neighborsFirst} onClick={() => setNeighborsFirst(!neighborsFirst)} /></div>
        <div className="flex items-center justify-between gap-4 border-t border-[#f0f0f0] py-3"><span>Protect full price<span className="block text-[12.5px] text-[#6b6b6b]">Hide released seats from anyone who paid full price here in the last 60 days</span></span><Toggle on={guard} onClick={() => setGuard(!guard)} /></div>
        <div className="flex items-center justify-between gap-4 border-t border-[#f0f0f0] py-3"><span>Re-release cancellations<span className="block text-[12.5px] text-[#6b6b6b]">Cancellations and no-shows go straight to members watching</span></span><Toggle on={autoRe} onClick={() => setAutoRe(!autoRe)} /></div>
        <div className="flex items-center justify-between border-t border-[#f0f0f0] py-3">Never release<span className="text-[#6b6b6b]">Sat 10 AM open studio</span></div>
      </div>
    </Card>
  );

  const GuestRow = (g: Guest) => (
    <button key={g.n} onClick={() => setProfile(g)} className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 border-t border-[#f0f0f0] py-3 text-left first:border-t-0 hover:bg-[#f8f8f8] @2xl:grid-cols-[40px_minmax(0,1fr)_100px_90px]">
      <span className="grid size-10 place-items-center rounded-full bg-[#f0f0f0] text-[13px] font-medium">{initials(g.n)}</span>
      <span className="min-w-0"><span className="block text-[14.5px] font-medium">{g.n} <span className="text-[12px] font-normal text-[#6b6b6b]">· {g.tier}</span></span><span className="block truncate text-[12.5px] text-[#6b6b6b]">{g.via}</span></span>
      <span className="text-[13px]">{g.visits === 1 ? <G>First visit</G> : `${g.visits} visits`}</span>
      <span className="hidden text-right text-[13px] text-[#6b6b6b] @2xl:block">${g.spend} total</span>
    </button>
  );

  const Coming = () => (
    <Card>
      <div className="flex items-center justify-between"><H2 sub="One profile per guest, merged from bookings, payments and visits.">Who&rsquo;s coming tonight</H2><span className="shrink-0 text-[12px] text-[#6b6b6b]">{tonight.length} guests</span></div>
      <div className="mt-4 flex flex-col">{tonight.map((g) => GuestRow(g))}</div>
    </Card>
  );

  const Buildings = () => (
    <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
      {BUILDINGS.map((b) => (
        <div key={b.name} className="rounded-[28px] bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,0.08)] ring-1 ring-[#f0f0f0]">
          <div className="flex gap-3">
            <span className="size-[60px] shrink-0 rounded-[14px] bg-[linear-gradient(135deg,#c9b8a3,#6f5a45)]" />
            <div><p className="text-[17px] font-medium">{b.name}</p><p className="mt-1 text-[12.5px] text-[#6b6b6b]">{b.mi} · {b.res} residents · {b.rent} avg rent</p></div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {[[b.visits, "Visits"], [`$${b.spend.toLocaleString()}`, "Spend"], [`${b.fresh}%`, "New customers"]].map(([v, l]) => (
              <div key={l as string}><p className="text-[16px] font-medium">{v}</p><p className="text-[12.5px] text-[#6b6b6b]">{l}</p></div>
            ))}
          </div>
          <div className="mt-5 flex gap-2">
            <button className="h-10 flex-1 rounded-full bg-[#f0f0f0] text-[13.5px] font-medium">See rewards</button>
            <button onClick={() => setBoosted((x) => (x.includes(b.name) ? x.filter((y) => y !== b.name) : [...x, b.name]))} className={`h-10 flex-1 rounded-full text-[13.5px] font-medium ${boosted.includes(b.name) ? "bg-[#99d5ff] text-[#000a14]" : "bg-[#000a14] text-white"}`}>{boosted.includes(b.name) ? "Boosting tonight ✓" : "Boost visits"}</button>
          </div>
        </div>
      ))}
    </div>
  );

  const Recap = () => (
    <Card>
      <H2 sub="Every Open Seats sale, the price, and why it happened.">Sell-through, last 7 days</H2>
      {guard && <p className="mt-3 rounded-[12px] bg-[#eef7f1] px-3 py-2 text-[13px] text-[#1f6b3d]">9 seats sold, 9 people new to you, $0 taken from full-price guests.</p>}
      <div className="mt-4 flex flex-col">
        {SALES.map((x) => (
          <div key={x.when} className="flex items-center gap-4 border-t border-[#f0f0f0] py-3 first:border-t-0">
            <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{x.cls} <span className="font-normal text-[#6b6b6b]">· {x.when}</span></span><span className="text-[12.5px] text-[#6b6b6b]">{x.why}</span></span>
            <span className="shrink-0 text-[14px]">{x.seats ? <>{x.seats} × ${x.price}</> : <span className="text-[#6b6b6b]">Held back</span>}</span>
          </div>
        ))}
      </div>
    </Card>
  );

  /* ---------- views ---------- */
  const views: Record<View, React.ReactNode> = {
    today: (
      <>
        <Header eyebrow="Today · Thursday, 4:12 PM" title="Good afternoon, Kiln & Co." sub="Three classes tonight. One needs a nudge." />
        <button onClick={() => setRecap(true)} className="mt-6 flex w-full items-center gap-4 rounded-[20px] bg-[#000a14] p-5 text-left text-white">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#99d5ff] text-[#000a14]"><Icon name="spark" size={18} /></span>
          <span className="flex-1"><span className="block text-[15px] font-medium">Your weekly recap is ready</span><span className="text-[13px] text-white/60">8 Bilt members came in through Open Seats this month. 3 have booked again at full price.</span></span>
          <span className="text-[13px] font-medium text-[#99d5ff]">Open →</span>
        </button>
        {events.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {events.map((e) => (
              <div key={e.id} className="os-reveal flex items-center gap-3 rounded-[16px] border border-[#e0ccac] bg-[#fbf7ef] px-4 py-3 text-[14px]">
                <span style={{ color: GOLD }}><Icon name="spark" size={16} /></span><span className="flex-1">{e.text}</span>
                {e.undo && <button onClick={() => undoFree(e.undo as string)} className="text-[13px] font-medium underline underline-offset-4">Undo</button>}
              </div>
            ))}
          </div>
        )}
        <div className="mt-8 grid grid-cols-1 gap-3 @3xl:grid-cols-3">
          {[
            { t: `${slow.name} is at ${slow.booked} of ${slow.cap}`, s: `Thursdays usually land around ${slow.usual}.`, cta: slow.release ? "Released ✓" : "Release seats", go: () => release(slow.id), done: slow.release },
            { t: `${tonight.filter((g) => g.visits === 1).length} first-time guests tonight`, s: "Both came through Open Seats.", cta: "Ask about them", go: () => askText("Who's new tonight?") },
            { t: "38 members want Thursday pottery", s: "Totals from members' watches nearby.", cta: added ? "Drafted ✓" : "Draft a class", go: () => setAdded(true), done: added },
          ].map((a) => (
            <div key={a.t} className="flex flex-col justify-between gap-4 rounded-[20px] bg-[#f8f8f8] p-5">
              <div><p className="text-[15px] font-medium leading-snug">{a.t}</p><p className="mt-1 text-[13px] text-[#6b6b6b]">{a.s}</p></div>
              <button onClick={a.go} disabled={a.done} className={`h-9 self-start rounded-full px-4 text-[13px] font-medium ${a.done ? "bg-white text-good" : "bg-[#000a14] text-white"}`}>{a.cta}</button>
            </div>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-1 gap-6 @5xl:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">{Classes()}{Coming()}</div>
      </>
    ),
    desk: (
      <>
        <Header eyebrow="Front desk · Tonight" title="Who’s walking in tonight." sub="Every booking in one list, wherever it came from. Check people in, mark no-shows." />
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {classes.map((c) => <button key={c.id} onClick={() => setDeskCls(c.id)} className={`h-10 rounded-full px-4 text-[13.5px] font-medium ${deskCls === c.id ? "bg-[#000a14] text-white" : "bg-[#f0f0f0]"}`}>{c.time} · {c.name} <span className="opacity-60">{c.booked}/{c.cap}</span></button>)}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_300px]">
          <Card>
            <div className="flex items-center justify-between"><H2>{classes.find((c) => c.id === deskCls)?.name}</H2>
              <span className="flex gap-3 text-[12px] text-[#6b6b6b]">{(["Open Seats", "Direct", "Class pack", "ClassPass"] as const).map((v) => <span key={v}>{roster.filter((r) => r.cls === deskCls && r.via === v && r.status !== "cancelled").length} {v}</span>)}</span>
            </div>
            <div className="mt-4 flex flex-col">
              {roster.filter((r) => r.cls === deskCls).map((r) => (
                <div key={r.id} className={`flex items-center gap-3 border-t border-[#f0f0f0] py-3 first:border-t-0 ${r.status === "cancelled" || r.status === "noshow" ? "opacity-45" : ""}`}>
                  <span className="grid size-9 place-items-center rounded-full bg-[#f0f0f0] text-[12px] font-medium">{initials(r.n)}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-medium">{r.n}{r.first && <span className="ml-2 text-[12px] font-normal" style={{ color: GOLD }}>First visit</span>}</span>
                    <span className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11.5px] font-medium ${r.via === "Open Seats" ? "bg-[#f0f7fe] text-[#24435c]" : "bg-[#f0f0f0] text-[#6b6b6b]"}`}>{r.via}</span></span>
                  {r.status === "booked" ? (
                    <span className="flex gap-2">
                      <button onClick={() => setRoster((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: "in" } : x)))} className="h-9 rounded-full bg-[#000a14] px-4 text-[13px] font-medium text-white">Check in</button>
                      <button onClick={() => freeSeat(r, "noshow")} className="h-9 rounded-full bg-[#f0f0f0] px-3.5 text-[13px] font-medium">No-show</button>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-[13px]">{r.status === "in" ? <span className="text-good">Checked in ✓</span> : <span className="text-[#6b6b6b]">{r.status === "noshow" ? "No-show" : "Cancelled"}</span>}{r.status !== "in" && <button onClick={() => undoFree(r.id)} className="underline underline-offset-4">Undo</button>}</span>
                  )}
                </div>
              ))}
            </div>
            <button onClick={() => { const r = roster.find((x) => x.cls === deskCls && x.status === "booked"); if (r) freeSeat(r, "cancelled"); }} className="mt-4 text-[13px] text-[#6b6b6b] underline underline-offset-4">Simulate a late cancellation</button>
          </Card>
          <Card>
            <H2 sub={autoRe ? "Re-release is on. Freed seats go to members watching nearby." : "Re-release is off. Turn it on in Your rules."}>What just happened</H2>
            <div className="mt-4 flex flex-col gap-3 text-[13.5px]">
              {events.length ? events.map((e) => <p key={e.id} className="border-l-2 pl-3" style={{ borderColor: GOLD }}>{e.text}</p>) : <p className="text-[#6b6b6b]">Nothing yet. Cancellations and no-shows show up here.</p>}
            </div>
          </Card>
        </div>
      </>
    ),
    seats: (
      <>
        <Header eyebrow="Open Seats · Tonight, Thursday" title="Fill tonight’s empty seats with your neighbors." sub="You set the floor and the window. Bilt only offers seats you’d otherwise leave empty, to members nearby." />
        <section className="mt-8 rounded-[24px] bg-[#000a14] p-6 text-white">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-[560px]">
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-white/50">Your goal</p>
              <p className="mt-2 text-[22px] font-medium leading-snug">Fill my weeknight classes <span className="underline decoration-[#99d5ff] decoration-2 underline-offset-4">without discounting my regulars</span>.</p>
              <p className="mt-3 text-[13px] text-white/60">Your concierge turned that into a plan. It acts inside the plan and asks you about anything outside it.</p>
              <ul className="mt-3 flex flex-col gap-1.5 text-[13.5px] text-white/85">
                <li>· Release up to {maxSeats} seats, {hours}h before class, never under ${floor}</li>
                <li>· {guard ? "Hide seats from anyone who paid full price in the last 60 days" : "Full-price guard is off"}</li>
                <li>· {neighborsFirst ? "Nearby buildings get first look for 20 minutes" : "Everyone nearby sees releases at once"}</li>
                <li>· Hold seats for neighbors whose rules fit. They approve before paying</li>
              </ul>
            </div>
            <div className="w-[240px] rounded-[18px] bg-white/10 p-4">
              <p className="text-[12px] text-white/60">This week</p>
              <p className="mt-1 text-[28px] font-medium">{stats.filled} seats</p>
              <p className="text-[13px] text-white/70">filled{guard ? ", all new to you, $0 from full-price guests" : ""}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#99d5ff]" style={{ width: `${Math.min(100, (stats.filled / 45) * 100)}%` }} /></div>
              <p className="mt-1.5 text-[11.5px] text-white/50">Weekly target: 45</p>
            </div>
          </div>
        </section>
        <div className="mt-6">{Stats()}</div>
        <div className="mt-8 grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_340px]">{Classes()}{Demand()}</div>
        <div className="mt-6 grid grid-cols-1 gap-6 @4xl:grid-cols-[340px_minmax(0,1fr)]">{Rules()}{Recap()}</div>
      </>
    ),
    guests: (
      <>
        <Header eyebrow="Guests · Merged profiles" title="Everyone who’s come through your door." sub="One profile per guest, merged from your booking system, payments and Bilt visits." />
        <p className="mt-4 flex items-center gap-2 text-[13px] text-[#6b6b6b]"><NOS /> Open Seats adds the First visit and Via Open Seats filters.</p>
        <div className="mt-8 flex flex-wrap gap-2">
          {["All", "Tonight", "First visit", "Regulars", "Via Open Seats"].map((f) => <button key={f} onClick={() => setFilter(f)} className={`h-9 rounded-full border px-4 text-[13px] font-medium transition-colors ${filter === f ? "border-transparent bg-[#e6e8eb] text-[#000a14]" : "border-[#e1e4e6] bg-white text-[#000a14] hover:border-[#b3b7bb]"}`}>{f}</button>)}
        </div>
        <Card className="mt-4">
          <div className="flex flex-col">
            {GUESTS.filter((g) => filter === "All" || (filter === "Tonight" && g.cls) || (filter === "First visit" && g.visits === 1) || (filter === "Regulars" && g.visits >= 3) || (filter === "Via Open Seats" && g.via.startsWith("Open Seats"))).map((g) => GuestRow(g))}
          </div>
        </Card>
        <p className="mt-4 text-[12.5px] text-[#6b6b6b]">You only see activity at Kiln &amp; Co. Nothing from other businesses.</p>
      </>
    ),
    campaigns: (
      <>
        <Header eyebrow="Campaigns" title="Small nudges that bring people back." sub="Turn one on and it runs by itself. Turn it off anytime." />
        <p className="mt-4 flex items-center gap-2 text-[13px] text-[#6b6b6b]"><NOS /> Neighborhood Campaigns already target buildings and first-time guests. Open Seats ties offers to seats that are actually open.</p>
        <div className="mt-8 grid grid-cols-1 gap-4 @3xl:grid-cols-2">
          {[
            { t: "Welcome perk", s: "First-time guests get $10 off their next class, sent the morning after.", on: perk, flip: () => setPerk(!perk), stat: `${perks.length + 6} sent this month` },
            { t: "Bilt Cash bonus on slow slots", s: "Extra Bilt Cash on classes under half full 3 hours before start.", on: bonus, flip: () => setBonus(!bonus), stat: "Filled 11 seats last month" },
            { t: "Rent Day spotlight", s: "Show up in members' Rent Day picks on the 1st, when they're in the app.", on: rentDay, flip: () => setRentDay(!rentDay), stat: "Next: Jan 1" },
            { t: "Building boosts", s: "Put tonight's open seats in front of residents of one building.", on: boosted.length > 0, flip: () => setBoosted(boosted.length ? [] : BUILDINGS.slice(0,1).map(b=>b.name)), stat: boosted.length ? `Boosting ${boosted.join(", ")}` : "Pick a building in Neighborhood" },
          ].map((c) => (
            <Card key={c.t}>
              <div className="flex items-start justify-between gap-4"><div><p className="text-[16px] font-medium">{c.t}</p><p className="mt-1.5 text-[13.5px] leading-snug text-[#6b6b6b]">{c.s}</p></div><Toggle on={c.on} onClick={c.flip} /></div>
              <p className="mt-5 text-[12.5px]" style={{ color: c.on ? GOLD : "#6b6b6b" }}>{c.stat}</p>
            </Card>
          ))}
        </div>
      </>
    ),
    neighborhood: (
      <>
        <Header eyebrow="Your neighborhood · Greenpoint" title="Who’s nearby, and what they want." sub="Totals from Bilt members within a mile. You never see who is watching." />
        <div className="mt-8 grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <H2 sub="Members watching for pottery near you, by day and time.">When people want to come</H2>
            <div className="mt-5 grid grid-cols-[80px_repeat(7,minmax(0,1fr))] gap-1.5 text-[12px]">
              <span />{DAYS.map((d) => <span key={d} className="text-center text-[#6b6b6b]">{d}</span>)}
              {SLOTS.map((s, si) => (
                <div key={s} className="contents">
                  <span className="self-center text-[#6b6b6b]">{s}</span>
                  {HEAT.map((day, di) => { const v = day[si] ?? 0; return <span key={di} title={`${v} members`} className="grid h-11 place-items-center rounded-[10px] font-medium" style={{ background: `rgba(141,97,0,${Math.min(0.9, 0.06 + v / 42)})`, color: v > 18 ? "#fff" : "#000a14" }}>{v}</span>; })}
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <H2>Top asks nearby</H2>
            <div className="mt-4 flex flex-col">{DEMAND.map((d) => <div key={d.what} className="flex items-center gap-3 border-t border-[#f0f0f0] py-3 first:border-t-0"><span className="w-9 text-[18px] font-medium" style={{ color: GOLD }}>{d.n}</span><span><span className="block text-[14px] font-medium">{d.what}</span><span className="text-[12.5px] text-[#6b6b6b]">{d.note}</span></span></div>)}</div>
          </Card>
        </div>
        <h2 className="mt-8 text-[20px] font-medium">Neighbors to team up with</h2>
        <p className="mt-1 text-[13.5px] text-[#6b6b6b]">Nearby businesses that share a lot of your guests. Counts are totals only.</p>
        <div className="mt-4 grid grid-cols-1 gap-4 @3xl:grid-cols-2">
          {PARTNERS.map((p) => (
            <Card key={p.name}>
              <div className="flex items-start justify-between gap-3"><div><p className="text-[16px] font-medium">{p.name}</p><p className="text-[12.5px] text-[#6b6b6b]">{p.kind}</p></div><span className="text-right"><span className="block text-[20px] font-medium" style={{ color: GOLD }}>{p.shared}</span><span className="text-[12px] text-[#6b6b6b]">shared guests</span></span></div>
              <p className="mt-4 text-[14px]">Idea: {p.idea}.</p>
              <button onClick={() => setProposed((x) => [...x, p.name])} disabled={proposed.includes(p.name)} className={`mt-4 h-10 rounded-full px-4 text-[13.5px] font-medium ${proposed.includes(p.name) ? "bg-[#f0f0f0] text-good" : "bg-[#000a14] text-white"}`}>{proposed.includes(p.name) ? "Proposal sent ✓" : `Propose to ${p.name}`}</button>
            </Card>
          ))}
        </div>
        <h2 className="mt-8 flex items-center gap-3 text-[20px] font-medium">Buildings sending you guests <NOS /></h2>
        <div className="mt-4">{Buildings()}</div>
      </>
    ),
    settings: (
      <>
        <Header eyebrow="Settings" title="How Open Seats runs for you." />
        <div className="mt-8 grid grid-cols-1 gap-6 @4xl:grid-cols-2">
          {Rules()}
          <div className="flex flex-col gap-6">
            <Card>
              <div className="flex items-start justify-between gap-3"><H2 sub="Neighborhood OS reads these to merge guest profiles.">Connected systems</H2><NOS /></div>
              <div className="mt-4 flex flex-col text-[14px]">
                {[["Booking system", "Connected"], ["Payments", "Connected"], ["Bilt Card visits", "Connected"]].map(([n, s]) => <div key={n} className="flex items-center justify-between border-t border-[#f0f0f0] py-3 first:border-t-0">{n}<span className="text-[13px] text-good">{s}</span></div>)}
              </div>
            </Card>
            <Card>
              <div className="flex items-start justify-between gap-4"><H2 sub="Get Open Seats suggestions as a text and reply YES to approve.">Approve by text</H2><Toggle on={textApprove} onClick={() => setTextApprove(!textApprove)} /></div>
              {textApprove && (
                <div className="mt-4 flex flex-col gap-2 rounded-[20px] bg-[#f8f8f8] p-4 text-[13.5px]">
                  <span className="max-w-[85%] self-start rounded-[16px] rounded-bl-[6px] bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">Bilt: Glaze night is at 3 of 10 tonight. Release 4 seats at $39? Reply YES</span>
                  <span className="self-end rounded-[16px] rounded-br-[6px] bg-[#000a14] px-3.5 py-2.5 text-white">YES</span>
                  <span className="max-w-[85%] self-start rounded-[16px] rounded-bl-[6px] bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">Done. 4 seats are live, neighbors first. I&rsquo;ll text you when they go.</span>
                </div>
              )}
            </Card>
            <Card>
              <H2>What you can and can&rsquo;t see</H2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[#6b6b6b]">You see guests who booked or paid at Kiln &amp; Co., and their history here. You see demand as totals. You never see a member&rsquo;s activity at other businesses, or who is watching.</p>
            </Card>
          </div>
        </div>
      </>
    ),
  };

  return (
    <div className="flex h-screen bg-white text-[#000a14]">
      <aside className="flex h-screen w-[245px] shrink-0 flex-col justify-between border-r border-[#f0f0f0] px-7 pb-8 pt-7">
        <div>
          <Wordmark />
          <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#6b6b6b]">Neighborhood OS · Demo</p>
          <div className="mt-8 flex items-center gap-3 rounded-[16px] bg-[#f8f8f8] p-3">
            <span className="grid size-10 place-items-center rounded-[12px] bg-[#000a14] text-[13px] font-semibold text-white">K&amp;C</span>
            <div><p className="text-[14px] font-medium">Kiln &amp; Co.</p><p className="text-[12px] text-[#6b6b6b]">Greenpoint · Pottery</p></div>
          </div>
          <nav className="mt-8 flex flex-col">
            {NAV.map(([v, i, l]) => (
              <button key={v} onClick={() => { if (tools) void navigate({hash:""}); setView(v); if (chatMode === "full") setChatMode("panel"); }} className={`flex h-12 items-center gap-2.5 rounded-[12px] px-2 text-[15px] font-medium ${(tools ? v === "seats" : view === v) && chatMode !== "full" ? "bg-[#f0f0f0] text-[#000a14]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}><Icon name={i} />{l}</button>
            ))}
            <button onClick={() => setChatMode("full")} className={`flex h-12 items-center gap-2.5 rounded-[12px] px-2 text-[15px] font-medium ${chatMode === "full" ? "bg-[#f0f0f0] text-[#000a14]" : "text-[#6b6b6b] hover:text-[#000a14]"}`}><Icon name="bell" />Concierge</button>
          </nav>
        </div>
        <Link to="/desktop" className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Member view →</Link>
      </aside>

      {chatMode === "full" ? (
        <main className="min-w-0 flex-1 p-2"><MerchantChat wide chat={chat} s={studio} onExpand={() => setChatMode("panel")} onClose={() => setChatMode("closed")} /></main>
      ) : (
        <main className="no-scrollbar min-w-0 flex-1 overflow-y-auto px-10 pb-16 pt-11">
          <div className="@container mx-auto max-w-[1080px]"><Notice error={inventory.error ?? publish.error} />{tools ? <>
    <div className="flex flex-wrap gap-4 text-sm underline underline-offset-4">
      <Link to="#inventory">Open Seats</Link><Link to="#release">Release seats</Link><Link to="#sources">Scout sources</Link>
    </div>
    <InventoryTools source={tools} />
  </> : views[view]}</div>
        </main>
      )}

      {chatMode === "panel" && (
        <aside className="h-screen w-[380px] shrink-0 py-3 pr-3"><MerchantChat chat={chat} s={studio} onExpand={() => setChatMode("full")} onClose={() => setChatMode("closed")} /></aside>
      )}
      {chatMode === "closed" && (
        <button onClick={() => setChatMode("panel")} className="fixed bottom-6 right-6 z-20 flex h-12 items-center gap-2 rounded-full bg-[#000a14] pl-4 pr-5 text-[14px] font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.2)]"><Icon name="bell" size={18} />Ask your concierge</button>
      )}

      {recap && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-black/25" onClick={() => setRecap(false)}>
          <div className="w-[520px] rounded-[28px] bg-white p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><Eyebrow>Weekly recap · Dec 7 to 13</Eyebrow><RoundBtn icon="collapse" label="Close" onClick={() => setRecap(false)} /></div>
            <p className="mt-4 text-[24px] font-medium leading-snug tracking-[-0.01em]"><G>8 Bilt members</G> came in through Open Seats this month. <G>3</G> have booked again at full price.</p>
            <div className="mt-6 grid grid-cols-3 gap-2">
              {[["$1,880", "Spent by Open Seats guests"], ["9 of 9", "Seats to people new to you"], ["$0", "Taken from full-price guests"]].map(([v, l]) => <div key={l} className="rounded-[16px] bg-[#f8f8f8] p-3"><p className="text-[18px] font-medium">{v}</p><p className="text-[12px] leading-snug text-[#6b6b6b]">{l}</p></div>)}
            </div>
            <p className="mt-5 text-[14px]">Most came from <b className="font-medium">Marlowe Court</b>. Glaze night filled every time it was released.</p>
            <p className="mt-2 text-[14px]">Next week: 38 members are watching for Thursday evening pottery. Want to add a class?</p>
            <div className="mt-6 flex gap-2"><button onClick={() => { setAdded(true); setRecap(false); }} className="h-11 flex-1 rounded-full bg-[#000a14] text-[14px] font-medium text-white">{added ? "Class drafted ✓" : "Add Thursday 7 PM"}</button><button onClick={() => setRecap(false)} className="h-11 rounded-full bg-[#f0f0f0] px-5 text-[14px] font-medium">Later</button></div>
            <p className="mt-4 text-[12px] text-[#6b6b6b]">Sent every Monday by email{textApprove ? " and text" : ""}.</p>
          </div>
        </div>
      )}
      {profile && (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/20" onClick={() => setProfile(null)}>
          <aside className="h-full w-[420px] overflow-y-auto bg-white p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between"><Eyebrow>Guest profile</Eyebrow><RoundBtn icon="collapse" label="Close" onClick={() => setProfile(null)} /></div>
            <div className="mt-5 flex items-center gap-4">
              <span className="grid size-14 place-items-center rounded-full bg-[#f0f0f0] text-[17px] font-medium">{initials(profile.n)}</span>
              <div><p className="text-[22px] font-medium">{profile.n}</p><p className="text-[13px] text-[#6b6b6b]">Bilt {profile.tier} · Greenpoint resident</p></div>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2">
              {[[profile.visits, "Visits"], [`$${profile.spend}`, "Spend here"], [profile.visits === 1 ? "New" : "Regular", "Status"]].map(([v, l]) => (
                <div key={l as string} className="rounded-[16px] bg-[#f8f8f8] p-3"><p className="text-[16px] font-medium">{v}</p><p className="text-[12px] text-[#6b6b6b]">{l}</p></div>
              ))}
            </div>
            <div className="mt-6 rounded-[16px] p-4" style={{ background: "#f0f7fe" }}><p className="flex gap-2 text-[14px]"><span aria-hidden>✦</span><span>{profile.note}</span></p></div>
            <h3 className="mt-6 text-[14px] font-medium">History at Kiln &amp; Co.</h3>
            <ul className="mt-2 flex flex-col text-[13.5px]">
              <li className="flex justify-between border-t border-[#f0f0f0] py-2.5"><span>{profile.cls ? `Tonight · ${classes.find((c) => c.id === profile.cls)?.name}` : `${profile.last} · Wheel throwing`}</span><span className="text-[#6b6b6b]">{profile.via.split(" · ")[0]}</span></li>
              {profile.visits > 1 && <li className="flex justify-between border-t border-[#f0f0f0] py-2.5"><span>Nov 20 · Glaze night</span><span className="text-[#6b6b6b]">Paid with Bilt Card</span></li>}
              {profile.visits > 2 && <li className="flex justify-between border-t border-[#f0f0f0] py-2.5"><span>Oct 30 · Hand-building basics</span><span className="text-[#6b6b6b]">Booking system</span></li>}
            </ul>
            <p className="mt-6 text-[12px] text-[#6b6b6b]">Merged from your booking system, payments and Bilt visits. Shows only activity at your studio.</p>
            <button onClick={() => setPerks((p) => (p.includes(profile.n) ? p : [...p, profile.n]))} disabled={perks.includes(profile.n)} className="mt-5 h-11 w-full rounded-full bg-[#000a14] text-[14px] font-medium text-white disabled:bg-[#f0f0f0] disabled:text-good">{perks.includes(profile.n) ? "Welcome perk sent ✓" : "Send a welcome perk"}</button>
          </aside>
        </div>
      )}
    </div>
  );
}
