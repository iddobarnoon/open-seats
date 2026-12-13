"use client";

import { useRef, useState } from "react";
import { Composer, Icon, RoundBtn, type Ctx } from "@/components/desktop/Shell";
import { CARDS, CategoryRow, FakeMap, Feed, LocationPill, MockCard, Rail, Screen, SectionTitle, Thread, Welcome, pick, useConcierge, type Concierge } from "./parts";

/* Design exploration: where the concierge chat lives on the desktop dashboard. Five layouts, each a scaled-down,
   clickable mock of the whole screen with placeholder feed content. Every variant shows the same interaction: tap a
   bell on a card, category, benefit or the location, and it lands as a context node in that variant's chat surface. */

type Key = "A" | "B" | "C" | "D" | "E";
type Info = { name: string; why: string; pros: string[]; cons: string[]; tryIt: string };

const INFO: Record<Key, Info> = {
  A: {
    name: "Persistent right rail",
    why: "Today’s layout. Map and concierge share a fixed 343px column; the feed scrolls beside it. Chat is always visible and the bell has an obvious destination.",
    pros: ["Concierge never more than a glance away", "Bell → node lands in a fixed, predictable spot", "Map and chat stay in context while browsing"],
    cons: ["Permanently spends ~25% of the screen, even for people who only browse", "Narrow column cramps answers with results", "Map and chat compete for the same column height"],
    tryIt: "Tap a bell on any card, category, the benefit or “Near home”, then ask.",
  },
  B: {
    name: "Floating command bar",
    why: "A composer pinned bottom-center over a full-width feed, like Spotlight. A bell attaches the node right into the bar; sending grows an answer sheet upward. The map becomes a feed tile.",
    pros: ["Feed gets the full width back", "Chat is always one keystroke away and feels central, AI-first", "Bell → node lands in the same bar everywhere on the page", "Sheet collapses back to a bar, so browsing is never blocked"],
    cons: ["Covers the bottom of the feed", "Longer conversations need a hand-off to full chat", "Map loses its always-visible spot"],
    tryIt: "Tap a bell: the node appears in the bar. Send it to grow the sheet; collapse it with the chevron.",
  },
  C: {
    name: "Slide-over drawer",
    why: "No persistent panel. A Concierge button (or any bell) slides a drawer over the feed from the right, with the tapped node already attached.",
    pros: ["Cleanest browse view", "Familiar pattern (help / cart drawers)", "Room for a full conversation when open"],
    cons: ["Concierge is out of sight by default: the least AI-first option", "Drawer hides the feed you were refining", "Extra open/close step every time"],
    tryIt: "Tap a bell or the Concierge button; close with x or by clicking the dimmed feed.",
  },
  D: {
    name: "Chat-first split",
    why: "Conversation on the left (~40%); the right becomes the results canvas the chat filters live. Attaching a node already previews the filter.",
    pros: ["Most AI-first: the conversation drives the page", "Results stay big and visual, not squeezed into a column", "Live filtering makes the agent’s work legible"],
    cons: ["Heavy for people who just want to browse", "Benefits and category browsing get demoted", "Empty state needs strong prompts to not feel blank"],
    tryIt: "Tap a bell on a card or category: the canvas highlights matches before you even send.",
  },
  E: {
    name: "Inline ask",
    why: "An “Ask your concierge” bar at the top of the feed. Answers land inline as a card group in the feed itself; each row (and each result) has its own bell for follow-ups.",
    pros: ["Answers are first-class feed content, same cards as browsing", "No separate surface to learn", "Great for one-shot questions"],
    cons: ["Bell scrolls you back to the top to ask", "Multi-turn conversations get awkward inline", "The ask bar scrolls away as you browse"],
    tryIt: "Tap a bell anywhere: the node jumps into the ask bar at the top. Answers appear as a group under it.",
  },
};

export default function ChatVariants() {
  const [v, setV] = useState<Key>("B");
  const keys: Key[] = ["A", "B", "C", "D", "E"];
  return (
    <div className="min-h-screen bg-[#ffffff] px-10 pb-20 pt-8 text-[#000a14]">
      <div className="mx-auto max-w-[1280px]">
        <div className="flex items-center gap-3">
          <RoundBtn icon="left" label="Back to dashboard" href="/desktop" size={36} />
          <span className="text-[13px] text-[#6b6b6b]">Design exploration · Concierge layout</span>
        </div>
        <h1 className="mt-5 text-[28px] font-semibold tracking-[-0.01em]">Where does the concierge live?</h1>
        <p className="mt-1 max-w-[720px] text-[15px] text-[#6b6b6b]">Five layouts for the chat on the main screen. Each mock is clickable: tap a bell on a card, a category, the benefit or the location to send it to the concierge as a context node.</p>

        <div role="tablist" className="mt-6 inline-flex rounded-full bg-[#f0f0f0] p-1">
          {keys.map((k) => (
            <button key={k} role="tab" aria-selected={v === k} onClick={() => setV(k)} className={`rounded-full px-4 py-2 text-[14px] transition-colors ${v === k ? "bg-[#000a14] text-white" : "text-[#000a14] hover:bg-[#e6e6e6]"}`}>
              <span className="font-semibold">{k}</span> <span className={v === k ? "text-white/80" : "text-[#6b6b6b]"}>{INFO[k].name}</span>
            </button>
          ))}
        </div>

        {/* All variants stay mounted so each keeps its own state while you switch. */}
        {keys.map((k) => (
          <section key={k} hidden={v !== k} className="mt-6">
            <div className="flex flex-wrap gap-8">
              {k === "A" && <VariantA />}
              {k === "B" && <VariantB />}
              {k === "C" && <VariantC />}
              {k === "D" && <VariantD />}
              {k === "E" && <VariantE />}
              <Rationale k={k} info={INFO[k]} />
            </div>
          </section>
        ))}

        <div className="mt-10 rounded-[24px] border border-[#e1e3e4] p-6">
          <span className="rounded-full bg-[#99d5ff] px-2.5 py-1 text-[12px] font-semibold">Proposal</span>
          <h2 className="mt-3 text-[20px] font-semibold">Recommendation: B, the floating command bar, borrowing D’s live canvas</h2>
          <div className="mt-2 grid max-w-[1000px] gap-2 text-[14.5px] leading-relaxed text-[#3a3d40]">
            <p>B is the only layout that is AI-first and browse-friendly at once. The bar is always on screen and centered, so the concierge reads as the main way in, but it costs no permanent column: the feed gets the full width back and the map becomes a feed tile.</p>
            <p>It also gives the bell one consistent home. Wherever you tap a bell (card, category, benefit, location), the node lands in the same bar under your cursor’s line of sight, and the sheet only grows when there is an answer to show.</p>
            <p>Two things to borrow: from D, dim and highlight the feed behind the sheet so results are legible on the page itself; and a clear “Open full chat” hand-off to /desktop/chat once a conversation goes past a few turns. A is a safe fallback if testing shows members miss the always-open map.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Rationale({ k, info }: { k: Key; info: Info }) {
  return (
    <div className="flex w-[330px] shrink-0 flex-col gap-4 pt-1">
      <div>
        <span className="text-[13px] font-semibold text-[#6b6b6b]">Variant {k}</span>
        <h2 className="text-[20px] font-semibold leading-tight">{info.name}</h2>
      </div>
      <p className="text-[14.5px] leading-relaxed text-[#3a3d40]">{info.why}</p>
      <List title="Pros" items={info.pros} mark="+" />
      <List title="Cons" items={info.cons} mark="–" />
      <p className="flex gap-2 rounded-[16px] bg-[#f8f8f8] p-3 text-[13.5px] text-[#3a3d40]"><span className="pt-0.5"><Icon name="bell" size={15} /></span>{info.tryIt}</p>
    </div>
  );
}
function List({ title, items, mark }: { title: string; items: string[]; mark: string }) {
  return (
    <div>
      <span className="text-[13px] font-semibold">{title}</span>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {items.map((t) => <li key={t} className="flex gap-2 text-[14px] text-[#3a3d40]"><span className="w-3 shrink-0 text-[#6b6b6b]">{mark}</span>{t}</li>)}
      </ul>
    </div>
  );
}

function ChatComposer({ c, width, placeholder }: { c: Concierge; width?: number | string; placeholder?: string }) {
  return <Composer value={c.draft} onChange={c.setDraft} onSend={() => c.send()} context={c.ctx} onClearContext={() => c.setCtx(null)} width={width} placeholder={placeholder} />;
}

/* A. Current: persistent right rail (map + concierge). */
function VariantA() {
  const c = useConcierge();
  return (
    <Screen>
      <div className="flex h-full">
        <Rail />
        <main className="min-w-0 flex-1 overflow-y-auto px-10 pb-10 pt-7">
          <div className="mb-6"><LocationPill onBell={c.setCtx} /></div>
          <Feed onBell={c.setCtx} />
        </main>
        <aside className="flex w-[343px] shrink-0 flex-col gap-3 border-l border-[#f0f0f0] p-4">
          <FakeMap h={190} />
          <div className="min-h-0 flex-1 overflow-y-auto px-1 pt-2">{c.msgs.length ? <Thread c={c} compact /> : <Welcome c={c} />}</div>
          <ChatComposer c={c} width="100%" />
        </aside>
      </div>
    </Screen>
  );
}

/* B. Floating command bar: composer pinned bottom-center; sending grows an answer sheet upward. */
function VariantB() {
  const c = useConcierge();
  const [open, setOpen] = useState(false);
  const send = () => { c.send(); setOpen(true); };
  const showSheet = open && c.msgs.length > 0;
  return (
    <Screen>
      <div className="relative flex h-full">
        <Rail />
        <main className="min-w-0 flex-1 overflow-y-auto px-10 pb-[160px] pt-7">
          <div className="mb-6"><LocationPill onBell={c.setCtx} /></div>
          <Feed onBell={c.setCtx} mapInFeed dimExcept={showSheet ? c.lastResults : null} />
        </main>
        <div className="pointer-events-none absolute bottom-6 left-[72px] right-0 flex justify-center">
          <div className="pointer-events-auto flex w-[640px] flex-col gap-2">
            {showSheet && (
              <div className="rounded-[26px] border border-[#eceff1] bg-white p-5 shadow-[0_12px_32px_rgba(0,10,20,0.16)]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13px] font-semibold"><span className="size-2 rounded-full bg-[#99d5ff]" />Concierge</span>
                  <div className="flex gap-1.5">
                    <RoundBtn icon="expand" label="Open full chat" size={30} href="/desktop/chat" />
                    <button type="button" aria-label="Collapse" onClick={() => setOpen(false)} className="grid size-[30px] place-items-center rounded-full bg-[#f0f0f0]"><svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 5l4 4 4-4" /></svg></button>
                  </div>
                </div>
                <div className="max-h-[330px] overflow-y-auto"><Thread c={c} onBell={c.setCtx} /></div>
              </div>
            )}
            {!showSheet && c.msgs.length > 0 && (
              <button type="button" onClick={() => setOpen(true)} className="self-center rounded-full bg-white px-3.5 py-1.5 text-[12.5px] shadow-[0_4px_12px_rgba(0,10,20,0.12)]">Show last answer</button>
            )}
            <Composer value={c.draft} onChange={c.setDraft} onSend={send} context={c.ctx} onClearContext={() => c.setCtx(null)} width="100%" placeholder="Ask your concierge, or tap a bell…" />
          </div>
        </div>
      </div>
    </Screen>
  );
}

/* C. Slide-over drawer: hidden by default; a bell or the Concierge button opens it with the node attached. */
function VariantC() {
  const c = useConcierge();
  const [open, setOpen] = useState(false);
  const attach = (x: Ctx) => { c.setCtx(x); setOpen(true); };
  return (
    <Screen>
      <div className="relative flex h-full overflow-hidden">
        <Rail />
        <main className="min-w-0 flex-1 overflow-y-auto px-10 pb-10 pt-7">
          <div className="mb-6 flex items-center justify-between">
            <LocationPill onBell={attach} />
            <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-full bg-[#000a14] px-4 py-2.5 text-[14px] text-white"><Icon name="spark" size={16} />Concierge</button>
          </div>
          <Feed onBell={attach} mapInFeed />
        </main>
        <div onClick={() => setOpen(false)} className={`absolute inset-0 bg-[#000a14]/15 transition-opacity duration-300 ${open ? "opacity-100" : "pointer-events-none opacity-0"}`} />
        <aside className={`absolute right-0 top-0 flex h-full w-[440px] flex-col gap-3 bg-white p-5 shadow-[-12px_0_32px_rgba(0,10,20,0.12)] transition-transform duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${open ? "translate-x-0" : "translate-x-full"}`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[15px] font-semibold"><span className="size-2 rounded-full bg-[#99d5ff]" />Concierge</span>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-full bg-[#f0f0f0]"><svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l8 8M11 3l-8 8" /></svg></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pt-2">{c.msgs.length ? <Thread c={c} onBell={c.setCtx} /> : <Welcome c={c} />}</div>
          <ChatComposer c={c} width="100%" />
        </aside>
      </div>
    </Screen>
  );
}

/* D. Chat-first split: conversation left (~40%), results canvas right, filtered live. */
function VariantD() {
  const c = useConcierge();
  const live = c.ctx ? pick(c.ctx, c.draft) : c.lastResults;
  const activeCat = c.ctx?.place === "Category" ? c.ctx.title.replace(" seats", "") : null;
  return (
    <Screen>
      <div className="flex h-full">
        <Rail />
        <section className="flex w-[40%] shrink-0 flex-col gap-3 border-r border-[#f0f0f0] p-6">
          <span className="flex items-center gap-2 text-[15px] font-semibold"><span className="size-2 rounded-full bg-[#99d5ff]" />Concierge</span>
          <div className="min-h-0 flex-1 overflow-y-auto pt-2">{c.msgs.length ? <Thread c={c} onBell={c.setCtx} /> : <Welcome c={c} />}</div>
          <ChatComposer c={c} width="100%" />
        </section>
        <main className="min-w-0 flex-1 overflow-y-auto px-8 pb-10 pt-7">
          <div className="mb-5 flex items-center justify-between"><LocationPill onBell={c.setCtx} /><div className="w-[180px]"><FakeMap h={56} /></div></div>
          <div className="mb-5"><CategoryRow onBell={c.setCtx} active={activeCat} /></div>
          <SectionTitle right={live ? (
            <span className="flex items-center gap-2 text-[13px] text-[#6b6b6b]">
              {c.ctx ? "Previewing" : "Filtered by concierge"} · {live.length} of {CARDS.length}
              {!c.ctx && <button type="button" onClick={c.reset} className="rounded-full bg-[#f0f0f0] px-2.5 py-1 text-[#000a14]">Clear</button>}
            </span>
          ) : <span className="text-[13px] text-[#6b6b6b]">All open seats</span>}>Results</SectionTitle>
          <div className="grid grid-cols-3 gap-5">
            {CARDS.map((card) => <MockCard key={card.id} card={card} onBell={c.setCtx} dim={!!live && !live.includes(card.id)} hot={!!live && live.includes(card.id)} />)}
          </div>
        </main>
      </div>
    </Screen>
  );
}

/* E. Inline ask: an ask bar on top of the feed; answers appear as card groups in the feed. */
function VariantE() {
  const c = useConcierge();
  const scroller = useRef<HTMLElement>(null);
  const attach = (x: Ctx) => { c.setCtx(x); scroller.current?.scrollTo({ top: 0, behavior: "smooth" }); };
  const pairs: { q: string; ctx?: Ctx; ids: string[]; text: string }[] = [];
  c.msgs.forEach((m, i) => {
    const prev = c.msgs[i - 1];
    if (m.role === "agent" && prev) pairs.push({ q: prev.text, ...(prev.ctx ? { ctx: prev.ctx } : {}), ids: m.results ?? [], text: m.text });
  });
  return (
    <Screen>
      <div className="flex h-full">
        <Rail />
        <main ref={scroller} className="min-w-0 flex-1 overflow-y-auto px-10 pb-10 pt-7">
          <div className="mb-5"><LocationPill onBell={attach} /></div>
          <ChatComposer c={c} width="100%" placeholder="Ask your concierge…" />
          <div className="mt-6 flex flex-col gap-4">
            {[...pairs].reverse().map((p, i) => (
              <div key={pairs.length - i} className="rounded-[24px] bg-[#f8f8f8] p-5">
                <div className="mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[13px] font-semibold"><span className="size-2 rounded-full bg-[#99d5ff]" />Concierge{p.ctx ? ` · about ${p.ctx.title}` : ""}</span>
                  <span className="text-[13px] text-[#6b6b6b]">“{p.q}”</span>
                </div>
                <p className="mb-4 text-[15px]">{p.text}</p>
                <div className="flex gap-4">{p.ids.map((id) => { const card = CARDS.find((x) => x.id === id); return card ? <MockCard key={id} card={card} onBell={attach} w={220} /> : null; })}</div>
              </div>
            ))}
          </div>
          <div className="mt-7"><Feed onBell={attach} mapInFeed /></div>
        </main>
      </div>
    </Screen>
  );
}

