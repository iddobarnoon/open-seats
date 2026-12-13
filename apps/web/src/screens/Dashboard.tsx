import { BILT_CASH_PROMPT } from "@open-seats/domain/BiltCash"
import { Link, useLocation, useNavigate } from "react-router"
import { useCallback, useEffect, useRef, useState } from "react"
import { useListings, useMe, useTimeZone } from "../api/queries.ts"
import { Composer, Icon, RoundBtn, Wordmark } from "../components/Shell.tsx"
import { AskProvider, type AskCtx } from "../components/Ask.tsx"
import { CATS, CategoryTabs, ExperienceFeed } from "../components/ExperienceFeed.tsx"
import { LocationPicker, type Place } from "../components/LocationPicker.tsx"
import { Result } from "../shared.tsx"
import { ACTIVITIES, activitiesFor, NO_FILTERS, WhenField, whenLabel, type FilterState } from "../components/Filters.tsx"
import { readRecent, remember, SearchSuggest, suggest, type Suggestion } from "../components/SearchSuggest.tsx"
import { useNow } from "../lib/clock.ts"
import { expiringCashFor } from "../lib/demo.ts"
import { dollars, points } from "../lib/format.ts"

const CHIPS = [
  { icon: "pharmacy", text: "Where's the closest Walgreens?" },
  { icon: "dumbbell", text: "Book a SoulCycle class" },
  { icon: "wallet", text: BILT_CASH_PROMPT },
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
  // `text` is what is typed in the What field; `query` is what was last searched (Enter, the search
  // button or a suggestion). Typing alone never changes the results.
  const [text, setText] = useState("")
  const [query, setQuery] = useState("")
  const [suggesting, setSuggesting] = useState(false)
  const [hint, setHint] = useState(-1)
  const [recents, setRecents] = useState(readRecent)
  const [filters, setFilters] = useState<FilterState>(NO_FILTERS)
  const [cat, setCat] = useState<string | null>(null)
  // Two views. Explore (the default) is curated card rows. Results is every match as a list next to a
  // map, with sort. Searching, picking a category or setting a filter moves you into results;
  // so does "See all on the map". "Book an Experience" in the breadcrumb brings you back to explore.
  const [results, setResults] = useState(false)
  const [mapOn, setMapOn] = useState(true)
  const narrowed = query.trim() !== "" || cat !== null || filters.activities.length > 0 || filters.times.length > 0 || filters.day !== null
  useEffect(() => { if (narrowed) setResults(true) }, [narrowed])
  const showResults = () => {
    setResults(true)
    setMapOn(true)
  }
  const startOver = () => {
    setText("")
    setQuery("")
    setCat(null)
    setFilters(NO_FILTERS)
    setResults(false)
    setMapOn(true)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const pickCat = (next: string | null) => {
    setCat(next)
    const allowed = activitiesFor(next)
    setFilters(f => ({ ...f, activities: f.activities.filter(a => allowed.includes(a)) }))
  }
  const [chatOpen, setChatOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [compact, setCompact] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  // The compact bar takes over once the big search bar has scrolled out of view.
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    const io = new IntersectionObserver(([e]) => setCompact(e !== undefined && !e.isIntersecting && e.boundingClientRect.top < 0))
    io.observe(form)
    return () => io.disconnect()
  }, [])
  // What the compact bar shows: the member's own inputs, or a gray placeholder when there are none.
  const acts = filters.activities.flatMap(k => ACTIVITIES.find(a => a.key === k)?.label ?? [])
  const catLabel = CATS.find(c => c.key === cat)?.label
  const pickedWhat = query.trim()
    ? `“${query.trim()}”`
    : [catLabel, acts.length ? `${acts[0]}${acts.length > 1 ? ` +${acts.length - 1}` : ""}` : undefined].filter(Boolean).join(" · ")
  const jumpTo = (then?: () => void) => {
    window.scrollTo({ top: 0, behavior: "smooth" })
    if (then) window.setTimeout(then, 350)
  }
  useEffect(() => {
    const read = () => setScrolled(window.scrollY > 700)
    read()
    window.addEventListener("scroll", read, { passive: true })
    return () => window.removeEventListener("scroll", read)
  }, [])
  const searchRef = useRef<HTMLInputElement>(null)
  const [picking, setPicking] = useState(false)
  useEffect(() => {
    if (hash === "#location") setPicking(true)
    if (hash === "#map") { setResults(true); setMapOn(true) }
    if (hash === "#explore" && listings.data) document.getElementById("explore")?.scrollIntoView()
  }, [hash, key, !!listings.data])
  const [ask, setAsk] = useState<AskCtx | null>(null)
  const [askKey, setAskKey] = useState(0)
  const closePicker = useCallback(() => setPicking(false), [])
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
    setChatOpen(true)
  }
  const name = data?.profile?.displayName || data?.member.displayName
  const balance = data?.profile?.pointsBalance ?? null
  const cash = data?.profile?.biltCashCents ?? null
  const now = useNow()
  const expiring = expiringCashFor(cash, now, zone)
  const pickedWhen = whenLabel(filters, now, zone)
  const hintGroups = suggesting ? suggest(text, listings.data ?? [], now, zone, recents) : []
  const hints = hintGroups.flatMap(group => group.items)
  const search = (value: string) => {
    if (value.trim()) setRecents(remember(`q:${value.trim()}`))
    setText(value.trim())
    setQuery(value.trim())
    setSuggesting(false)
    setHint(-1)
    searchRef.current?.blur()
    showResults()
  }
  const pickHint = (item: Suggestion) => {
    if (item.kind === "category" || item.kind === "activity") {
      setRecents(remember(item.recent))
      setText("")
      setQuery("")
      setCat(item.cat)
      setFilters(f => ({ ...f, activities: item.kind === "activity" ? [item.activity] : [] }))
      setSuggesting(false)
      setHint(-1)
      searchRef.current?.blur()
      showResults()
    } else search(item.query)
  }
  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      setSuggesting(true)
      if (hints.length) setHint(h => (h + (e.key === "ArrowDown" ? 1 : -1) + hints.length + (h < 0 && e.key === "ArrowUp" ? 1 : 0)) % hints.length)
    }
    if (e.key === "Escape") { setSuggesting(false); setHint(-1) }
  }
  return (
    <AskProvider value={openAsk}>
        <main className="mx-auto w-full min-w-0 max-w-[1428px] flex-1 pb-16 px-4 md:pl-8 xl:pl-[60px] md:pr-6 pt-[30px]">

          <header className="mb-5 grid grid-cols-[1fr_auto] items-start gap-x-6 gap-y-4 xl:grid-cols-[1fr_auto_1fr]">
            <div className="pt-1">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[14px]">
                <a href="https://www.bilt.com/rewards/neighborhood" className="text-[#6b6b6b] transition-colors hover:text-[#000a14]">Concierge services</a>
                <span className="text-[#b5b8bb]"><Icon name="right" size={14} /></span>
                <button onClick={startOver} aria-current={results ? undefined : "page"} className={`transition-colors ${results ? "text-[#6b6b6b] hover:text-[#000a14]" : "font-medium text-[#000a14]"}`}>Book an Experience</button>
                {results && <>
                  <span className="text-[#b5b8bb]"><Icon name="right" size={14} /></span>
                  <span aria-current="page" className="font-medium text-[#000a14]">{query.trim() ? `“${query.trim()}”` : CATS.find(c => c.key === cat)?.label ?? "All experiences"}</span>
                </>}
              </nav>
            </div>
            <div className="col-span-2 row-start-2 xl:col-span-1 xl:col-start-2 xl:row-start-1">
              <CategoryTabs value={cat} onChange={pickCat} />
            </div>
            <div className="justify-self-end xl:col-start-3 xl:row-start-1">
              {balance != null || cash != null ? (
                <div className="text-right">
                  <p className="text-[15px] font-medium tabular-nums">{[balance != null ? points(balance) : null, cash != null ? `${dollars(cash)} Bilt Cash` : null].filter(Boolean).join(" · ")}</p>
                  {expiring && <p className="mt-0.5 text-[13px] text-[#8d6100]">{dollars(expiring.cents)} expires {expiring.on}</p>}
                </div>
              ) : (
                <Link to="/account" className="text-[14px] font-medium underline underline-offset-4">Connect Bilt to see your points</Link>
              )}
            </div>
          </header>


          <h1 className="sr-only">Book an Experience</h1>
          <form ref={formRef} role="search" onSubmit={e => { e.preventDefault(); const item = hint >= 0 ? hints[hint] : undefined; if (item) pickHint(item); else search(text) }} className="mx-auto flex h-[64px] max-w-[860px] items-center rounded-full border border-[#dddfe1] bg-white pl-1.5 pr-2 shadow-[0_2px_10px_rgba(0,10,20,0.07)] transition-shadow focus-within:shadow-[0_4px_18px_rgba(0,10,20,0.12)]">
            <div className="relative flex min-w-0 flex-[1.15] basis-0">
            <label className="flex min-w-0 flex-1 cursor-text flex-col rounded-full py-2 pl-6 pr-4 transition-colors hover:bg-[#f5f5f5] focus-within:bg-[#f5f5f5]">
              <span className="text-[12px] font-medium">What</span>
              <span className="flex items-center gap-2">
                <input ref={searchRef} value={text} onChange={e => { setText(e.target.value); setSuggesting(true); setHint(-1) }} onFocus={() => setSuggesting(true)} onBlur={() => setSuggesting(false)} onKeyDown={onSearchKey} role="combobox" aria-expanded={suggesting && hints.length > 0} aria-autocomplete="list" autoComplete="off" placeholder="Pottery, pilates, comedy, a studio…" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#8f9294]" />
                {(text || query) && <button type="button" aria-label="Clear search" onMouseDown={e => e.preventDefault()} onClick={() => { setText(""); setQuery(""); setHint(-1); searchRef.current?.focus() }} className="grid size-6 shrink-0 place-items-center rounded-full bg-[#f0f0f0] text-[#6b6b6b] hover:bg-[#e6e6e6]"><svg viewBox="0 0 20 20" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg></button>}
              </span>
            </label>
            {suggesting && hints.length > 0 && <SearchSuggest groups={hintGroups} active={hint} onPick={pickHint} />}
            </div>
            <span className="h-9 w-px shrink-0 bg-[#e6e8ea]" />
            <div id="location" className="relative min-w-0 flex-1 basis-0">
              <button type="button" onClick={() => setPicking(!picking)} aria-expanded={picking} className={`flex w-full items-center gap-2.5 rounded-full py-2 pl-6 pr-4 text-left outline-none transition-colors hover:bg-[#f5f5f5] focus:outline-none ${picking ? "bg-[#f5f5f5]" : ""}`}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[12px] font-medium">Where</span>
                  <span className="truncate text-[14px]"><span className="font-medium">{place.label}</span> <span className="text-[#8f9294]">{place.area}{Number.isFinite(radius) ? ` · ${radius} mi` : ""}</span></span>
                </span>
                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" className={`ml-1 shrink-0 transition-transform duration-200 ${picking ? "rotate-180" : ""}`}><path d="M5 8l5 5 5-5" /></svg>
              </button>
              {picking && <LocationPicker home={home} place={place} areas={areas} onPlace={setPlace} radius={radius} onRadius={setRadius} onClose={closePicker} />}
            </div>
            <span className="h-9 w-px shrink-0 bg-[#e6e8ea]" />
            <WhenField value={filters} onChange={setFilters} now={now} zone={zone} />
            <button type="submit" aria-label="Search" className="ml-2 grid size-12 shrink-0 place-items-center rounded-full bg-[#2f6aa3] text-white transition-colors hover:bg-[#285c8e]">
              <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 3.8 3.8" /></svg>
            </button>
          </form>

          <section className="mt-6">
            <Result query={listings}>{rows => <ExperienceFeed near={near} listings={rows} place={place} radius={radius} query={query} onClearQuery={() => { setText(""); setQuery("") }} filters={filters} onFilters={setFilters} cat={cat} mapOn={mapOn} onMapOn={setMapOn} results={results} onResults={showResults} onLocate={at => setPlace({ id: "now", label: "Near me now", area: "Current location", short: "you", icon: "pin", coords: at })} />}</Result>
          </section>
        </main>

        <div aria-hidden={!compact} className={`fixed inset-x-0 top-0 z-40 border-b border-[#eef0f2] bg-white/95 backdrop-blur transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${compact ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0"}`}>
          <div className="flex h-[76px] items-center justify-between gap-6 px-6 md:px-8">
            <Link to="/desktop" tabIndex={compact ? 0 : -1} className="shrink-0"><Wordmark /></Link>
            <div className="flex h-[52px] min-w-0 items-center rounded-full border border-[#dddfe1] bg-white pl-2 pr-1.5 shadow-[0_2px_10px_rgba(0,10,20,0.08)]">
              <button tabIndex={compact ? 0 : -1} onClick={() => jumpTo(() => searchRef.current?.focus())} className="flex min-w-0 items-center gap-2 truncate rounded-full px-4 py-2 text-[15px] font-medium hover:bg-[#f5f5f5]">
                <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="#2f6aa3" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 3.8 3.8" /></svg>
                <span className={`max-w-[220px] truncate ${pickedWhat ? "" : "font-normal text-[#6b6b6b]"}`}>{pickedWhat || "Any experience"}</span>
              </button>
              <span className="h-6 w-px shrink-0 bg-[#e6e8ea]" />
              <button tabIndex={compact ? 0 : -1} onClick={() => jumpTo(() => setPicking(true))} className="flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-[15px] font-medium hover:bg-[#f5f5f5]">
                {place.label}
              </button>
              <span className="h-6 w-px shrink-0 bg-[#e6e8ea]" />
              <button tabIndex={compact ? 0 : -1} onClick={() => jumpTo()} className={`whitespace-nowrap rounded-full px-4 py-2 text-[15px] hover:bg-[#f5f5f5] ${pickedWhen ? "font-medium" : "text-[#6b6b6b]"}`}>{pickedWhen ?? "Any time"}</button>
              <button tabIndex={compact ? 0 : -1} aria-label="Edit search" onClick={() => jumpTo(() => searchRef.current?.focus())} className="ml-1 grid size-10 shrink-0 place-items-center rounded-full bg-[#2f6aa3] text-white hover:bg-[#285c8e]">
                <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.2 13.2 3.8 3.8" /></svg>
              </button>
            </div>
            <div className="hidden shrink-0 lg:block">
              {balance != null || cash != null ? (
                  <div className="text-right">
                    <p className="text-[15px] font-medium tabular-nums">{[balance != null ? points(balance) : null, cash != null ? `${dollars(cash)} Bilt Cash` : null].filter(Boolean).join(" · ")}</p>
                    {expiring && <p className="mt-0.5 text-[13px] text-[#8d6100]">{dollars(expiring.cents)} expires {expiring.on}</p>}
                  </div>
                ) : (
                  <Link to="/account" className="text-[14px] font-medium underline underline-offset-4">Connect Bilt to see your points</Link>
                )}
            </div>
          </div>
        </div>
        {scrolled && (
          <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="fixed bottom-6 left-1/2 z-40 flex h-10 -translate-x-1/2 items-center gap-2 rounded-full bg-white pl-3.5 pr-4 text-[14px] font-medium text-[#000a14] shadow-[0_6px_20px_rgba(0,10,20,0.16)] ring-1 ring-[#e6e8ea] transition-colors hover:bg-[#f8f8f8] animate-[os-ask-in_.25s_ease-out]">
            <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 16V4M5 9l5-5 5 5" /></svg>
            Back to top
          </button>
        )}
        {chatOpen ? (
          <div role="dialog" aria-label="Concierge" className="fixed bottom-5 right-5 z-40 flex h-[min(660px,calc(100dvh-40px))] w-[min(400px,calc(100vw-40px))] flex-col rounded-[28px] border border-[#e2e4e6] bg-white shadow-[0_24px_60px_rgba(0,10,20,0.22)] animate-[os-ask-in_.3s_cubic-bezier(0.32,0.72,0,1)]">
            <div className="flex items-center gap-2 p-4">
              <RoundBtn icon="expand" label="Expand concierge" href="/chat" />
              <RoundBtn icon="list" label="Your concierge settings" href="/concierge" />
              <button onClick={() => setChatOpen(false)} aria-label="Close concierge" className="ml-auto grid size-8 place-items-center rounded-full bg-[#f0f0f0] text-[#6b6b6b] hover:bg-[#e6e6e6] hover:text-[#000a14]">
                <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M5 5l10 10M15 5 5 15" /></svg>
              </button>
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
        ) : (
          <button onClick={() => setChatOpen(true)} className="fixed bottom-6 right-6 z-40 flex h-12 items-center gap-2.5 rounded-full bg-[#000a14] pl-4 pr-5 text-[15px] font-medium text-white shadow-[0_8px_24px_rgba(0,10,20,0.28)] transition-transform hover:-translate-y-0.5 animate-[os-ask-in_.3s_ease-out]">
            <Icon name="bell" size={18} /> Ask concierge
          </button>
        )}
    </AskProvider>
  )
}
