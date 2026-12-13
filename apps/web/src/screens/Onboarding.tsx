import { useLocation, useNavigate } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { MemberPreferences } from "@open-seats/domain"
import { useApi } from "../api/context.tsx"
import { keys, useConfig, useListings, useMe, useTimeZone } from "../api/queries.ts"
import type { Member, MeView } from "../api/types.ts"
import { matchesInterests, fitsSchedule } from "../lib/discovery.ts"
import { Result, Notice } from "../shared.tsx"
import { lazy, useCallback, useState } from "react";
import { Icon, Wordmark } from "../components/Shell.tsx";
import { LaunchIntro } from "../components/LaunchIntro.tsx";

const MemberIntro = lazy(() => import("../member-intro/IntroFlow.tsx"))
type Stage = "rent-day" | "launch" | "questions"

const TILES: [string, string][] = [
  ["Pottery", "linear-gradient(135deg,#d9c3a5,#8a6a48)"], ["Tufting", "linear-gradient(135deg,#e7c6d7,#a46a8a)"],
  ["Pilates", "url(/img/pilates.webp) center/cover"], ["Sauna", "url(/img/sauna.webp) center/cover"],
  ["Comedy", "linear-gradient(135deg,#f2d27a,#c08a1e)"], ["Live music", "url(/img/gig.webp) center/cover"],
  ["Supper clubs", "url(/img/supper.webp) center/cover"], ["Cooking", "url(/img/ramen.webp) center/cover"],
  ["Salsa", "linear-gradient(135deg,#f0a58e,#b5482c)"], ["Author talks", "url(/img/bookstore.webp) center/cover"],
  ["Candle making", "linear-gradient(135deg,#f5e6c8,#c9a86a)"], ["Climbing", "linear-gradient(135deg,#c7d6c2,#5f7a58)"],
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SLOTS: [string, string][] = [["Morning", "before noon"], ["Afternoon", "noon to 5"], ["Evening", "5 to 8"], ["Late", "after 8"]];
const START_GRID = ["Mon-Evening", "Tue-Evening", "Wed-Evening", "Thu-Evening", "Sat-Afternoon", "Sun-Afternoon"];

function describe(grid: string[]) {
  const parts = SLOTS.map(([slot]) => {
    const days = DAYS.filter((d) => grid.includes(`${d}-${slot}`));
    if (!days.length) return "";
    const wk = ["Mon", "Tue", "Wed", "Thu", "Fri"], we = ["Sat", "Sun"];
    let label = days.join(", ");
    if (wk.every((d) => days.includes(d)) && we.every((d) => days.includes(d))) label = "any day";
    else if (wk.every((d) => days.includes(d)) && !days.some((d) => we.includes(d))) label = "weeknight";
    else if (we.every((d) => days.includes(d)) && days.length === 2) label = "weekend";
    const name = slot === "Late" ? "late night" : slot.toLowerCase();
    return `${label} ${name}${label === "any day" ? "" : "s"}`.replace("any day", "any");
  }).filter(Boolean);
  if (!parts.length) return "any time";
  if (parts.length <= 2) return parts.join(" and ");

  const counts = SLOTS.map(([slot]) => [slot === "Late" ? "late night" : slot.toLowerCase(), DAYS.filter((d) => grid.includes(`${d}-${slot}`)).length] as const);
  const top = Math.max(...counts.map(([, c]) => c));
  const mostly = counts.filter(([, c]) => c === top).map(([sl]) => `${sl}s`);
  return mostly.length > 2 ? `${grid.length} times a week, all over` : `${grid.length} times a week, mostly ${mostly.join(" and ")}`;
}
const STEPS = ["What you like", "When", "Who", "Spend", "Alerts", "Your concierge"]
const ALERTS = { daily: "Only when it’s worth it", weekly: "Weekly roundup", every: "Every match" } as const
const LAST = STEPS.length - 1;

function People({ n }: { n: number }) {

  return (
    <span className="grid size-16 place-items-center rounded-full bg-white">
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#000a14" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {n === 1 ? (
          <><circle cx="12" cy="7" r="4" /><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /></>
        ) : (
          <><circle cx="9" cy="7" r="4" /><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>
        )}
      </svg>
    </span>
  );
}

function Concierge({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="os-rise flex flex-col items-center text-center">
      <h1 className="text-[34px] font-medium leading-tight tracking-[-0.02em]">{children}</h1>
      {sub && <p className="mt-2 text-[15px] text-[#6b6b6b]">{sub}</p>}
    </div>
  );
}

const PICK_CAP = 3;
const GROUPS: [string, string[]][] = [
  ["Popular near you", ["Pottery", "Live music", "Pilates", "Supper clubs"]],
  ["Make something", ["Tufting", "Candle making", "Cooking"]],
  ["Move", ["Climbing", "Salsa"]],
  ["Unwind", ["Sauna", "Comedy", "Author talks"]],
];
const SLOTS_ART = [
  { left: "14%", top: "13%", width: "40%", height: "42%" },
  { left: "60%", top: "21%", width: "26%", height: "30%" },
  { left: "30%", top: "60%", width: "48%", height: "30%" },
];
function PickInterests({ likes, setLikes, onNext, count }: { count: number | undefined; likes: string[]; setLikes: (f: (s: string[]) => string[]) => void; onNext: () => void }) {
  const full = likes.length >= PICK_CAP;
  return (
    <div className="grid min-h-0 flex-1 md:grid-cols-2">
      <div className="flex min-h-0 flex-col px-4 lg:px-16">
        <div className="os-rise pt-4 text-center">
          <h1 className="text-balance text-[30px] font-medium tracking-[-0.02em]">What sounds like a good night?</h1>
          <p className="mx-auto mt-2 max-w-[400px] text-balance text-[15px] text-[#6b6b6b]">Pick up to {PICK_CAP} to start. Your concierge learns the rest as you go.</p>
        </div>
        <div className="no-scrollbar mx-auto mt-2 w-full max-w-[560px] flex-1 overflow-y-auto pb-10 pt-5 [mask-image:linear-gradient(to_bottom,transparent,black_28px,black_calc(100%-48px),transparent)]">
          {GROUPS.map(([g, items]) => (
            <div key={g} className="mb-6">
              <p className="mb-2.5 text-[13.5px] text-[#8f9294]">{g}</p>
              <div className="grid grid-cols-2 gap-2.5">
                {items.map((n) => {
                  const on = likes.includes(n), locked = full && !on;
                  return (
                    <button key={g + n} disabled={locked} aria-pressed={on} onClick={() => setLikes((s) => (on ? s.filter((x) => x !== n) : [...s, n]))} className={`flex h-14 items-center justify-between rounded-full border pl-3 lg:pl-6 pr-2.5 text-left text-[15px] font-medium outline-none transition-colors duration-200 focus:outline-none ${on ? "border-transparent bg-[#e6e8eb]" : locked ? "border-[#f0f0f0] bg-white text-[#b3b7bb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>
                      {n}
                      <span className={`grid size-9 place-items-center rounded-full ${on ? "bg-white" : "bg-[#f0f0f0]"}`}>{on ? <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg> : <span className="text-[18px] leading-none">+</span>}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="mx-auto w-full max-w-[560px] pb-8">
          <button disabled={!likes.length} onClick={onNext} className="flex h-14 w-full items-center justify-between rounded-full bg-[#000a14] px-7 text-[16px] font-medium text-white transition-opacity disabled:opacity-25">
            <span>{likes.length ? "Continue" : `Choose up to ${PICK_CAP}`}</span><span className="text-white/60"><span className="text-white">{likes.length}</span> / {PICK_CAP}</span>
          </button>
        </div>
      </div>
      <div className="relative hidden md:block overflow-hidden bg-[#f0f0f0]">
        {/* Only picks with a real photo appear here; the rest stay off the collage until they get one. */}
        {likes.map((n) => TILES.find((x) => x[0] === n)?.[1]).filter((bg): bg is string => bg !== undefined && bg.startsWith("url(")).map((bg, i) => (
          <figure key={bg} className="os-pop absolute transition-[left,top,width,height] duration-500 ease-out" style={SLOTS_ART[i]}>
            <div className="h-full w-full shadow-[0_10px_30px_rgba(0,0,0,0.12)]" style={{ background: bg }} />
          </figure>
        ))}
        {likes.length > 0 && (
          <p className="os-rise absolute bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#99d5ff] px-4 py-2 text-[13px] font-medium text-[#000a14]">
            {count === undefined ? likes.join(" · ") : `${count} matching experiences`}
          </p>
        )}
      </div>
    </div>
  );
}

export function Onboarding({ onSkip }: { onSkip: () => void }) {
  const me = useMe()
  return <Result query={me}>{({member}) => <Questions member={member} onSkip={onSkip} />}</Result>
}

function Questions({member, onSkip}: {member: Member; onSkip: () => void}) {
  const api = useApi()
  const client = useQueryClient()
  const navigate = useNavigate()
  const zone = useTimeZone()
  const listings = useListings("any", zone)
  const rate = useConfig().data?.pointsPerDollar ?? 100
  const prefs = member.preferences
  const { state } = useLocation()
  const [stage, setStage] = useState<Stage>(state === "edit" ? "questions" : "rent-day")
  const endIntro = useCallback(() => setStage("questions"), [])
  const [step, setStep] = useState(0)
  // First-time onboarding starts with nothing picked; editing preferences later starts from what you saved.
  const [initial] = useState(() => state !== "edit" ? [] : TILES.map(([name]) => name).filter(name =>
    member.interests.some(interest => interest.toLowerCase() === name.toLowerCase())).slice(0, PICK_CAP))
  const [likes, setLikes] = useState(initial)
  const [grid, setGrid] = useState<string[]>(prefs ? [...prefs.availability] : START_GRID)
  const [seats, setSeats] = useState(prefs?.partySize === 2 ? "Bringing someone" : "Just me")
  const [budget, setBudget] = useState(prefs ? prefs.budgetDollars ?? 150 : 50)
  const [alerts, setAlerts] = useState<MemberPreferences["alerts"]>(prefs?.alerts ?? "daily")
  const ping = ALERTS[alerts]
  const preferences: MemberPreferences = {
    ...prefs,
    partySize: seats === "Just me" ? 1 : 2,
    availability: grid,
    budgetDollars: budget >= 150 ? null : budget,
    alerts
  }
  const matches = listings.data?.filter(l => matchesInterests(l, likes))
  const inBudget = matches?.filter(l => fitsSchedule(l, preferences, zone)).length
  const save = useMutation({
    mutationFn: (_destination: "/desktop#explore" | "/concierge") => {
      const additional = member.interests.filter(item =>
        ![...initial, ...likes].some(name => item.toLowerCase() === name.toLowerCase()))
      return api.me.update({ interests: [...likes, ...additional], preferences })
    },
    onSuccess: async (updated, destination) => {
      await client.cancelQueries({queryKey: keys.me})
      client.setQueryData<MeView>(keys.me, old => old && {...old, member: updated})
      void navigate(destination, {replace:true})
    }
  })
  const whenText = describe(grid);

  const whenShort = (() => {
    if (!grid.length) return "Any time";
    const days = new Set(grid.map((k) => k.split("-")[0]));
    const wk = ["Mon", "Tue", "Wed", "Thu", "Fri"].some((d) => days.has(d)), we = ["Sat", "Sun"].some((d) => days.has(d));
    const counts = SLOTS.map(([sl]) => grid.filter((k) => k.endsWith(sl)).length);
    const top = SLOTS[counts.indexOf(Math.max(...counts))]?.[0].toLowerCase() ?? "";
    return `${wk && we ? "Weekdays + weekends" : we ? "Weekends" : "Weekdays"} · mostly ${top === "late" ? "late" : top + "s"}`;
  })();

  const [paint, setPaint] = useState<null | boolean>(null);
  const setCell = (k: string, on: boolean) => setGrid((g) => (on ? (g.includes(k) ? g : [...g, k]) : g.filter((x) => x !== k)));
  const toggleLine = (keys: string[]) => setGrid((g) => (keys.every((k) => g.includes(k)) ? g.filter((x) => !keys.includes(x)) : [...new Set([...g, ...keys])]));
  const canNext = step === 0 ? likes.length > 0 : step === 1 ? grid.length > 0 : true;

  if (stage === "rent-day") return <MemberIntro onExplore={() => setStage("launch")} />
  if (stage === "launch") return <LaunchIntro onDone={endIntro} />
  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-white text-[#000a14] [&>main]:overflow-y-auto">

      <header className="flex justify-between md:grid md:grid-cols-[1fr_auto_1fr] items-center px-4 md:px-8 py-6">
        <button disabled={save.isPending} onClick={onSkip} aria-label="Back to Neighborhood" className="hidden md:block justify-self-start"><Wordmark /></button>

        <div className="flex items-center gap-4">
          <button onClick={() => setStep(step - 1)} aria-label="Back" disabled={step === 0 || save.isPending} className={`grid size-9 place-items-center rounded-full bg-[#f0f0f0] transition-opacity hover:bg-[#e6e6e6] ${step === 0 ? "pointer-events-none opacity-0" : ""}`}>
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#000a14" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3 5 8l5 5" /></svg>
          </button>
          <div className="flex items-center gap-2" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => <span key={s} title={s} className={`h-1.5 rounded-full transition-all duration-300 ${i === step ? "w-8 bg-[#000a14]" : i < step ? "w-1.5 bg-[#000a14]" : "w-1.5 bg-[#d0d3d6]"}`} />)}
          </div>
          <span className="size-9" aria-hidden />
        </div>
        <span className="flex items-center gap-4 justify-self-end">
          <button onClick={() => setStage("rent-day")} className="hidden sm:block text-[13px] text-[#6b6b6b] underline underline-offset-4">Replay intro</button>
          <button disabled={save.isPending} onClick={onSkip} className="text-[13px] text-[#6b6b6b] underline underline-offset-4">{prefs ? "Cancel" : "Skip for now"}</button>
        </span>
      </header>

      {step === 0 ? <PickInterests count={matches?.length} likes={likes} setLikes={setLikes} onNext={() => setStep(1)} /> : (
      <main key={step} className="flex flex-1 flex-col items-center justify-center-safe px-4 md:px-8 pb-12 md:pb-20 pt-4 [&>*]:shrink-0">
        {step === 1 && (
          <>
            <Concierge sub="Tap the times that usually work. I’ll only look in these windows.">When are you usually free?</Concierge>
            <div className="os-rise mt-8 w-full max-w-[640px] select-none" style={{ animationDelay: "120ms" }} onPointerUp={() => setPaint(null)} onPointerLeave={() => setPaint(null)}>
              <div className="mb-5 flex flex-wrap justify-center gap-2">
                {([
                  ["Weeknight evenings", ["Mon", "Tue", "Wed", "Thu", "Fri"].map((d) => `${d}-Evening`)],
                  ["Weekends", ["Sat", "Sun"].flatMap((d) => SLOTS.map(([sl]) => `${d}-${sl}`))],
                  ["Every evening", DAYS.map((d) => `${d}-Evening`)],
                ] as const).map(([label, keys]) => {
                  const ks = keys, on = ks.every((k) => grid.includes(k));
                  return <button key={label} onClick={() => toggleLine(ks)} className={`flex h-10 items-center gap-2 rounded-full border px-4 text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#99d5ff] ${on ? "border-transparent bg-[#e6e8eb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>{on ? "✓" : "+"} {label}</button>;
                })}
                {grid.length > 0 && <button onClick={() => setGrid([])} className="flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium text-[#6b6b6b] hover:bg-[#f0f0f0] hover:text-[#000a14]">Clear all</button>}
              </div>

              <div className="grid grid-cols-[76px_repeat(7,minmax(0,44px))] sm:grid-cols-[120px_repeat(7,44px)] justify-center gap-1 sm:gap-4">
                <span />
                {DAYS.map((d) => {
                  const keys = SLOTS.map(([sl]) => `${d}-${sl}`), full = keys.every((k) => grid.includes(k));
                  return <button key={d} onClick={() => toggleLine(keys)} title={`Select all of ${d}`} className={`h-9 rounded-[10px] text-[13.5px] font-medium transition-colors ${full ? "bg-[#e6f4ff] text-[#000a14]" : "text-[#4a4f55] hover:bg-[#f0f0f0]"}`}>{d}</button>;
                })}
                {SLOTS.map(([slot, sub]) => {
                  const keys = DAYS.map((d) => `${d}-${slot}`), full = keys.every((k) => grid.includes(k));
                  return (
                    <div key={slot} className="contents">
                      <button onClick={() => toggleLine(keys)} title={`Select every ${slot.toLowerCase()}`} className={`flex flex-col justify-center rounded-[12px] sm:px-3 text-left transition-colors ${full ? "bg-[#e6f4ff]" : "hover:bg-[#f0f0f0]"}`}>
                        <span className="text-[14px] font-medium">{slot}</span><span className="text-[11.5px] text-[#8f9294]">{sub}</span>
                      </button>
                      {DAYS.map((d) => {
                        const k = `${d}-${slot}`, on = grid.includes(k);
                        return (
                          <button key={k} aria-pressed={on} aria-label={`${d} ${slot}`}
                            onPointerDown={(e) => { e.preventDefault(); setPaint(!on); setCell(k, !on); }}
                            onPointerEnter={() => { if (paint !== null) setCell(k, paint); }}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setCell(k, !on); } }}
                            className={`w-full aspect-square rounded-[10px] border-2 outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-[#99d5ff] active:scale-90 ${on ? "border-[#99d5ff] bg-[#99d5ff]" : "border-[#e1e4e6] bg-white hover:border-[#8f9294]"}`} />
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <p className="mt-6 text-center text-[16px]">{grid.length ? <>You&rsquo;re free <b className="font-medium">{whenText}</b>.</> : <span className="text-[#6b6b6b]">Tap or drag across the boxes, or tap a day or time to fill it.</span>}</p>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <Concierge sub="I’ll hold the right number of seats.">Who usually comes with you?</Concierge>
            <div className="os-rise mt-10 grid w-full max-w-[640px] grid-cols-2 gap-5" style={{ animationDelay: "120ms" }}>
              {([["Just me", 1, "One seat. Easier to grab last minute."], ["Bringing someone", 2, "Two seats together, for a partner or a friend."]] as const).map(([t, n, sub]) => {
                const on = seats === t;
                return (
                  <button key={t} aria-pressed={on} onClick={() => setSeats(t)} className={`flex flex-col items-center gap-4 rounded-[24px] border-2 outline-none focus:outline-none px-6 py-8 text-center transition-all ${on ? "border-[#99d5ff] bg-[#eef8ff]" : "border-transparent bg-[#f8f8f8] hover:-translate-y-0.5 hover:bg-[#f0f0f0]"}`}>
                    <People n={n} />
                    <span><span className="block text-[18px] font-medium">{t}</span><span className="mt-1 block text-[13.5px] text-[#6b6b6b]">{sub}</span></span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <Concierge sub="Points and Bilt Cash count toward this. You can change it anytime.">How much do you like to spend?</Concierge>
            <div className="os-rise mt-9 w-full max-w-[520px] rounded-[24px] bg-[#f8f8f8] px-7 pb-6 pt-7" style={{ animationDelay: "120ms" }}>

              {budget >= 150 ? (
                <div className="text-center"><p className="text-[34px] font-medium tracking-[-0.02em]">Any price</p><p className="mt-0.5 text-[13px] text-[#6b6b6b]">No limit per seat</p></div>
              ) : (
                <div className="grid grid-cols-[1fr_1px_1fr] items-center text-center">
                  <div><p className="text-[34px] font-medium leading-tight tracking-[-0.02em]">${budget}<span className="ml-1 text-[16px] font-normal tracking-normal text-[#8f9294]">/ seat</span></p><p className="mt-0.5 text-[13px] text-[#6b6b6b]">Cash or card</p></div>
                  <div className="h-12 bg-[#e1e4e6]" />
                  <div><p className="text-[34px] font-medium leading-tight tracking-[-0.02em]">{(budget * rate).toLocaleString()}<span className="ml-1 text-[16px] font-normal tracking-normal text-[#8f9294]">/ seat</span></p><p className="mt-0.5 text-[13px] text-[#6b6b6b]">Bilt Points</p></div>
                </div>
              )}
              <input type="range" min={10} max={150} step={5} value={budget} onChange={(e) => setBudget(+e.target.value)} aria-label="Spend per seat" className="os-range mt-6 w-full" style={{ "--p": `${((budget - 10) / 140) * 100}%` } as React.CSSProperties} />
              <div className="relative mt-1 h-4 text-[12px] text-[#8f9294]">
                {[10, 50, 100, 150].map((v) => <span key={v} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${((v - 10) / 140) * 100}%` }}>${v}{v === 150 ? "+" : ""}</span>)}
              </div>
              {inBudget !== undefined && <p className="mt-6 border-t border-[#ebedef] pt-4 text-[14px]"><span className="font-medium text-gold">{inBudget} experiences</span> fit your preferences</p>}
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <Concierge sub="I’ll only reach out when a seat fits. Change it anytime.">How often should I ping you?</Concierge>
            <div className="os-rise mt-10 grid w-full max-w-[720px] sm:grid-cols-3 gap-4" style={{ animationDelay: "120ms" }}>
              {([["daily", "About 1 a day", 1], ["weekly", "Sundays", 0], ["every", "As they open", 3]] as const).map(([key, tag, n]) => {
                const t = ALERTS[key]
                const on = ping === t;
                return (
                  <button key={t} onClick={() => setAlerts(key)} aria-pressed={on} className={`flex flex-col items-center gap-5 rounded-[24px] border-2 outline-none focus:outline-none px-5 pb-6 pt-7 transition-all ${on ? "border-[#99d5ff] bg-[#eef8ff]" : "border-transparent bg-[#f8f8f8] hover:-translate-y-0.5 hover:bg-[#f0f0f0]"}`}>
                    <span className="hidden sm:flex h-[84px] w-[120px] flex-col justify-center gap-1.5">
                      {n === 0 ? (
                        <span className="flex h-full flex-col justify-center rounded-[14px] bg-white p-2.5 shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
                          <span className="h-2 w-10 rounded-full bg-[#000a14]" />
                          {[0, 1, 2].map((k) => <span key={k} className="mt-1.5 flex items-center gap-1.5"><span className="size-2.5 rounded-[3px] bg-[#99d5ff]" /><span className="h-1.5 flex-1 rounded-full bg-[#e1e4e6]" /></span>)}
                        </span>
                      ) : (
                        Array.from({ length: n }).map((_, k) => (
                          <span key={k} className="flex h-[22px] items-center gap-1.5 rounded-[9px] bg-white px-2 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ opacity: 1 - k * 0.2, transform: `scale(${1 - k * 0.04})` }}>
                            <span className="size-3 rounded-[4px] bg-[#99d5ff]" /><span className="h-1.5 flex-1 rounded-full bg-[#e1e4e6]" />
                          </span>
                        ))
                      )}
                    </span>
                    <span><span className="block text-[16px] font-medium">{t}</span><span className="mt-1 block text-[13px] text-[#6b6b6b]">{tag}</span></span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {step === LAST && (() => {

          const tile = "flex flex-col items-center gap-4 rounded-[24px] bg-[#f8f8f8] px-4 pb-5 pt-6";
          const art = "flex h-[76px] w-full items-center justify-center";
          const n = ping.startsWith("Only") ? 1 : ping.startsWith("Every") ? 3 : 0;
          return (
            <div className="flex w-full max-w-[760px] flex-col items-center text-center">

              <span className="os-pop relative mb-7 grid size-[84px] place-items-center rounded-full bg-[#f0f7fe] text-[#000a14]">
                <span className="absolute inset-0 rounded-full animate-[os-ring_1.4s_ease-out_0.9s_1]" />
                <span className="animate-[vx-bell_.9s_ease-in-out_0.6s_both] origin-[50%_20%]"><Icon name="bell" size={40} /></span>
              </span>
              <h1 className="os-rise text-[34px] font-medium tracking-[-0.02em]">Your concierge is ready</h1>
              <p className="os-rise mt-2 max-w-[460px] text-balance text-[15px] text-[#6b6b6b]" style={{ animationDelay: "80ms" }}>It&rsquo;ll use what you shared to suggest experiences, answer questions and hold seats for you. Nothing gets booked without your yes.</p>
              <div className="os-rise mt-9 grid w-full grid-cols-2 md:grid-cols-4 gap-3" style={{ animationDelay: "160ms" }}>
                <div className={tile}>
                  <span className={art}>
                    {likes.slice(0, 3).map((x, i) => (
                      <span key={x} className="-mx-2 size-[58px] rounded-[12px] border-[3px] border-[#f8f8f8] shadow-[0_2px_8px_rgba(0,0,0,0.10)]" style={{ background: TILES.find((t) => t[0] === x)?.[1], transform: `rotate(${[-6, 2, 8][i]}deg)`, zIndex: i }} />
                    ))}
                  </span>
                  <span><span className="block text-[15px] font-medium">You like</span><span className="mt-0.5 block text-[12.5px] leading-snug text-[#6b6b6b]">{likes.slice(0, 3).join(", ")}</span></span>
                </div>
                <div className={tile}>
                  <span className={art}>
                    <span className="grid grid-cols-7 gap-[3px] rounded-[10px] bg-white p-2 shadow-[0_2px_8px_rgba(0,0,0,0.08)]">
                      {SLOTS.flatMap(([sl]) => DAYS.map((dd) => <span key={dd + sl} className={`size-[9px] rounded-[2px] ${grid.includes(`${dd}-${sl}`) ? "bg-[#99d5ff]" : "bg-[#eef0f2]"}`} />))}
                    </span>
                  </span>
                  <span><span className="block text-[15px] font-medium">When</span><span className="mt-0.5 block text-[12.5px] leading-snug text-[#6b6b6b]">{whenShort.replace(" · ", ", ")}</span></span>
                </div>
                <div className={tile}>
                  <span className={art}>
                    <span className="rounded-[12px] bg-white px-4 py-2.5 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"><span className="block text-[20px] font-medium leading-none tracking-[-0.02em]">{budget >= 150 ? "Any" : `$${budget}`}</span><span className="mt-1 block text-[11px] text-[#8f9294]">{budget >= 150 ? "" : `${(budget * rate).toLocaleString()} pts · `}{seats === "Just me" ? "1 seat" : "2 seats"}</span></span>
                  </span>
                  <span><span className="block text-[15px] font-medium">Spend</span><span className="mt-0.5 block text-[12.5px] leading-snug text-[#6b6b6b]">{budget >= 150 ? "Any price" : `Up to $${budget} or ${(budget * rate).toLocaleString()} pts`}</span></span>
                </div>
                <div className={tile}>
                  <span className={`${art} flex-col gap-1.5`}>
                    {n === 0 ? (
                      <span className="flex w-[96px] flex-col rounded-[10px] bg-white p-2 shadow-[0_2px_8px_rgba(0,0,0,0.08)]"><span className="h-1.5 w-8 rounded-full bg-[#000a14]" />{[0, 1, 2].map((k) => <span key={k} className="mt-1.5 flex items-center gap-1.5"><span className="size-2 rounded-[2px] bg-[#99d5ff]" /><span className="h-1 flex-1 rounded-full bg-[#e1e4e6]" /></span>)}</span>
                    ) : Array.from({ length: n }).map((_, k) => (
                      <span key={k} className="flex h-[18px] w-[96px] items-center gap-1.5 rounded-[7px] bg-white px-2 shadow-[0_2px_8px_rgba(0,0,0,0.08)]" style={{ opacity: 1 - k * 0.2, transform: `scale(${1 - k * 0.04})` }}><span className="size-2.5 rounded-[3px] bg-[#99d5ff]" /><span className="h-1 flex-1 rounded-full bg-[#e1e4e6]" /></span>
                    ))}
                  </span>
                  <span><span className="block text-[15px] font-medium">Alerts</span><span className="mt-0.5 block text-[12.5px] leading-snug text-[#6b6b6b]">{ping}</span></span>
                </div>
              </div>
            </div>
          );
        })()}

        <div className="mt-10 flex w-full max-w-[520px] flex-col items-center gap-3">
          {step < LAST ? (
            <button disabled={!canNext} onClick={() => setStep(step + 1)} className="h-12 w-full rounded-full bg-[#000a14] text-[15px] font-medium text-white transition-opacity disabled:opacity-25">{step === 0 ? (likes.length ? `Continue with ${likes.length}` : "Pick at least one") : "Continue"}</button>
          ) : (
            <>
              <button disabled={save.isPending} onClick={() => save.mutate("/desktop#explore")} className="grid h-12 w-full place-items-center rounded-full bg-[#000a14] text-[15px] font-medium text-white disabled:opacity-50">{save.isPending ? "Saving…" : prefs ? "Save changes" : "Start exploring"}</button>
              <Notice error={save.error} />
              <p className="text-[13px] text-[#6b6b6b]">Save to your Open Seats profile. Change it anytime in <button disabled={save.isPending} className="underline underline-offset-4" onClick={() => save.mutate("/concierge")}>Your concierge</button>.</p>
            </>
          )}
        </div>
      </main>
      )}
    </div>
  );
}
