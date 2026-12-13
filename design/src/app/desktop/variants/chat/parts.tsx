"use client";

import { useState, type ReactNode } from "react";
import { Icon, type Ctx } from "@/components/desktop/Shell";

/* Shared mock pieces for the chat-layout variants. Placeholder content only: a handful of cards, categories, one
   benefit and the location, each with a bell that turns it into a context node for the concierge. */

export type Card = { id: string; title: string; place: string; img: string; cat: string; when: string; price: string };

export const CARDS: Card[] = [
  { id: "supper", title: "Supper club, 8 seats", place: "Chowning Pl", img: "/img/supper.webp", cat: "Food", when: "Tonight 7:30", price: "$48" },
  { id: "pilates", title: "Reformer Pilates", place: "Flatiron", img: "/img/pilates.webp", cat: "Fitness", when: "Tonight 6:00", price: "$22" },
  { id: "gig", title: "Late set, Blue Room", place: "West Village", img: "/img/gig.webp", cat: "Music", when: "Tonight 10:00", price: "$30" },
  { id: "sauna", title: "Sauna + cold plunge", place: "Williamsburg", img: "/img/sauna.webp", cat: "Wellness", when: "Tomorrow 9:00", price: "$35" },
  { id: "ramen", title: "Ramen workshop", place: "East Village", img: "/img/ramen.webp", cat: "Workshops", when: "Sat 2:00", price: "$40" },
  { id: "books", title: "Author night", place: "SoHo", img: "/img/bookstore.webp", cat: "Books", when: "Sun 6:00", price: "Free" },
];
export const CATS = ["Fitness", "Food", "Music", "Wellness", "Workshops", "Books"];
export const LOCATION: Ctx = { title: "Near home", place: "Chowning Place, Brooklyn" };
export const BENEFIT: Ctx = { title: "$40 Bilt Cash expires Jan 2", place: "Benefit", img: "/img/gig.webp" };

export const cardCtx = (c: Card): Ctx => ({ title: c.title, place: c.place, img: c.img });
export const catCtx = (cat: string): Ctx => ({ title: `${cat} seats`, place: "Category" });

type Msg = { role: "me" | "agent"; text: string; ctx?: Ctx; results?: string[] };

/* What the concierge would pick for a context node or a typed question. Canned, keyword-based. */
export function pick(ctx: Ctx | null, q: string): string[] {
  const hay = `${ctx?.title ?? ""} ${q}`.toLowerCase();
  const byCat = CARDS.filter((c) => hay.includes(c.cat.toLowerCase()) || hay.includes(c.id));
  if (byCat.length) return [...byCat, ...CARDS.filter((c) => !byCat.includes(c) && c.when.startsWith("Tonight"))].slice(0, 3).map((c) => c.id);
  if (hay.includes("cash")) return ["supper", "gig", "pilates"];
  return CARDS.filter((c) => c.when.startsWith("Tonight")).map((c) => c.id);
}

/* One concierge per variant: draft, attached context node, thread. */
export function useConcierge() {
  const [draft, setDraft] = useState("");
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const send = (text?: string) => {
    const q = (text ?? draft).trim();
    if (!q && !ctx) return;
    const results = pick(ctx, q);
    const me: Msg = ctx ? { role: "me", text: q || "Find me something like this", ctx } : { role: "me", text: q };
    const reply: Msg = { role: "agent", text: ctx ? `Open seats related to “${ctx.title}”, all bookable with Bilt.` : "Here’s what still has seats, closest first.", results };
    setMsgs((m) => [...m, me, reply]);
    setDraft("");
    setCtx(null);
  };
  const reset = () => { setMsgs([]); setCtx(null); setDraft(""); };
  const lastResults = [...msgs].reverse().find((m) => m.results)?.results ?? null;
  return { draft, setDraft, ctx, setCtx, msgs, send, reset, lastResults };
}
export type Concierge = ReturnType<typeof useConcierge>;

export function Bell({ onClick, label, dark = false }: { onClick: () => void; label: string; dark?: boolean }) {
  return (
    <button type="button" aria-label={`Send ${label} to concierge`} title="Send to concierge" onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`grid size-8 shrink-0 place-items-center rounded-full transition-colors ${dark ? "bg-white/90 text-[#000a14] hover:bg-white" : "bg-[#f0f0f0] text-[#000a14] hover:bg-[#99d5ff]"}`}>
      <Icon name="bell" size={15} />
    </button>
  );
}

export function MockCard({ card, onBell, dim = false, hot = false, w }: { card: Card; onBell: (c: Ctx) => void; dim?: boolean; hot?: boolean; w?: number | undefined }) {
  return (
    <div className={`min-w-0 shrink-0 transition-opacity duration-300 ${dim ? "opacity-25" : "opacity-100"}`} style={w ? { width: w } : undefined}>
      <div className={`relative aspect-[4/3] overflow-hidden rounded-[18px] bg-[#f0f0f0] ${hot ? "ring-2 ring-[#99d5ff] ring-offset-2" : ""}`} style={{ background: `url(${card.img}) center/cover` }}>
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium">{card.when}</span>
        <span className="absolute right-2.5 top-2.5"><Bell dark label={card.title} onClick={() => onBell(cardCtx(card))} /></span>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="truncate text-[14px] font-medium">{card.title}</span>
        <span className="text-[13px] text-[#6b6b6b]">{card.price}</span>
      </div>
      <span className="flex items-center gap-1 text-[12.5px] text-[#6b6b6b]"><Icon name="pin" size={12} />{card.place}</span>
    </div>
  );
}

export function Rail() {
  return (
    <aside className="flex w-[72px] shrink-0 flex-col items-center gap-3 border-r border-[#f0f0f0] pt-6">
      <span className="mb-6 grid size-10 place-items-center"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg></span>
      {["pin", "home", "plane", "rewards", "wallet"].map((n, i) => (
        <span key={n} className={`grid size-10 place-items-center rounded-full ${i === 0 ? "text-[#000a14]" : "text-[#989898]"}`}><Icon name={n} /></span>
      ))}
    </aside>
  );
}

export function LocationPill({ onBell }: { onBell: (c: Ctx) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-9 place-items-center rounded-full bg-[#f0f0f0]"><Icon name="home" size={16} /></span>
      <span className="text-[15px] font-semibold">Near home</span>
      <Bell label="your location" onClick={() => onBell(LOCATION)} />
    </div>
  );
}

export function BenefitTile({ onBell }: { onBell: (c: Ctx) => void }) {
  return (
    <div className="flex h-[110px] w-[300px] shrink-0 items-end justify-between gap-3 rounded-[18px] p-4 text-white" style={{ background: "linear-gradient(180deg,rgba(0,10,20,0.05),rgba(0,10,20,0.7)), url(/img/gig.webp) center/cover" }}>
      <span className="text-[15px] font-medium leading-tight">{BENEFIT.title}</span>
      <Bell dark label="this benefit" onClick={() => onBell(BENEFIT)} />
    </div>
  );
}

export function CategoryRow({ onBell, active }: { onBell: (c: Ctx) => void; active?: string | null }) {
  return (
    <div className="flex flex-wrap gap-2">
      {CATS.map((c) => (
        <span key={c} className={`flex items-center gap-1.5 rounded-full py-1 pl-3.5 pr-1 text-[13.5px] ${active === c ? "bg-[#000a14] text-white" : "bg-[#f8f8f8]"}`}>
          {c}
          <button type="button" aria-label={`Send ${c} to concierge`} onClick={() => onBell(catCtx(c))} className={`grid size-6 place-items-center rounded-full ${active === c ? "text-white" : "text-[#6b6b6b] hover:bg-[#99d5ff] hover:text-[#000a14]"}`}><Icon name="bell" size={13} /></button>
        </span>
      ))}
    </div>
  );
}

export function FakeMap({ h = 200, rounded = true }: { h?: number; rounded?: boolean }) {
  return (
    <div className={`relative overflow-hidden bg-[#eef1f3] ${rounded ? "rounded-[18px]" : ""}`} style={{ height: h }}>
      <svg className="absolute inset-0 size-full" preserveAspectRatio="none" viewBox="0 0 100 100"><path d="M0 30 L100 45 M0 70 L100 60 M30 0 L40 100 M70 0 L62 100" stroke="#ffffff" strokeWidth="2.5" fill="none" /></svg>
      {[[28, 40], [55, 52], [72, 30], [40, 72]].map(([x, y]) => (
        <span key={`${x}-${y}`} className="absolute size-3 rounded-full border-2 border-white bg-[#000a14]" style={{ left: `${x}%`, top: `${y}%` }} />
      ))}
      <span className="absolute size-4 rounded-full border-[3px] border-white bg-[#99d5ff] shadow" style={{ left: "48%", top: "44%" }} />
    </div>
  );
}

/* The thread: my messages as dark bubbles (with their context node), the agent's replies with result thumbnails. */
export function Thread({ c, compact = false, onBell }: { c: Concierge; compact?: boolean; onBell?: (x: Ctx) => void }) {
  return (
    <div className="flex flex-col gap-3">
      {c.msgs.map((m, i) => m.role === "me" ? (
        <div key={i} className="flex flex-col items-end gap-1.5">
          {m.ctx && <span className="flex items-center gap-2 rounded-full border border-[#e1e3e4] py-1 pl-1 pr-3 text-[12.5px]"><span className="size-6 rounded-full bg-[#f0f0f0]" style={m.ctx.img ? { background: `url(${m.ctx.img}) center/cover` } : undefined} />{m.ctx.title}</span>}
          <span className="max-w-[80%] rounded-[18px] bg-[#000a14] px-3.5 py-2 text-[14px] text-white">{m.text}</span>
        </div>
      ) : (
        <div key={i} className="flex flex-col gap-2">
          <span className="text-[14px] leading-snug">{m.text}</span>
          {m.results && (
            <div className={`flex gap-2 ${compact ? "flex-col" : "flex-wrap"}`}>
              {m.results.map((id) => { const card = CARDS.find((x) => x.id === id); return card ? (
                <span key={id} className="flex items-center gap-2.5 rounded-[14px] bg-[#f8f8f8] p-1.5 pr-2">
                  <span className="size-10 shrink-0 rounded-[10px]" style={{ background: `url(${card.img}) center/cover` }} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium">{card.title}</span><span className="text-[12px] text-[#6b6b6b]">{card.when} · {card.price}</span></span>
                  {onBell && <Bell label={card.title} onClick={() => onBell(cardCtx(card))} />}
                </span>
              ) : null; })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function Welcome({ c }: { c: Concierge }) {
  return (
    <div className="flex flex-col gap-3">
      <span className="text-[20px] font-medium leading-tight">Good evening. What are you in the mood for?</span>
      <span className="text-[13.5px] text-[#6b6b6b]">Tap a bell on anything to ask about it.</span>
      <div className="flex flex-col items-start gap-2">
        {["Last-minute seats tonight", "Use my Bilt Cash before it expires", "Something active this weekend"].map((t) => (
          <button key={t} type="button" onClick={() => c.send(t)} className="flex items-center gap-2 rounded-full bg-[#f8f8f8] px-3.5 py-2 text-[13.5px] hover:bg-[#f0f0f0]"><Icon name="spark" size={14} />{t}</button>
        ))}
      </div>
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <div className="mb-3 flex items-center justify-between"><span className="text-[17px] font-semibold">{children}</span>{right}</div>;
}

/* Standard browse feed. `dimExcept` dims cards not in the set (used by the chat-first canvas). */
export function Feed({ onBell, dimExcept, mapInFeed = false, cols }: { onBell: (c: Ctx) => void; dimExcept?: string[] | null; mapInFeed?: boolean; cols?: number }) {
  const dim = (id: string) => !!dimExcept && !dimExcept.includes(id);
  return (
    <div className="flex flex-col gap-7">
      <div>
        <SectionTitle>Your benefits</SectionTitle>
        <div className="flex gap-3 overflow-hidden">
          <BenefitTile onBell={onBell} />
          {mapInFeed ? <div className="w-[300px] shrink-0"><FakeMap h={110} /></div> : <div className="h-[110px] w-[300px] shrink-0 rounded-[18px] bg-[#f0f0f0]" />}
          <div className="h-[110px] w-[300px] shrink-0 rounded-[18px] bg-[#f8f8f8]" />
        </div>
      </div>
      <div>
        <SectionTitle>Browse by category</SectionTitle>
        <CategoryRow onBell={onBell} />
      </div>
      <div>
        <SectionTitle right={<Bell label="tonight's row" onClick={() => onBell({ title: "Open tonight", place: "Row" })} />}>Open tonight</SectionTitle>
        <div className={cols ? "grid gap-4" : "flex gap-4 overflow-hidden"} style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` } : undefined}>
          {CARDS.slice(0, cols ? 6 : 4).map((card) => <MockCard key={card.id} card={card} onBell={onBell} dim={dim(card.id)} hot={!!dimExcept && !dim(card.id)} w={cols ? undefined : 220} />)}
        </div>
      </div>
      {!cols && (
        <div>
          <SectionTitle>This weekend</SectionTitle>
          <div className="flex gap-4 overflow-hidden">
            {[...CARDS.slice(3), ...CARDS.slice(0, 1)].map((card) => <MockCard key={card.id} card={card} onBell={onBell} w={220} />)}
          </div>
        </div>
      )}
    </div>
  );
}

/* A scaled-down desktop screen. Inner canvas is 1280x800; transform keeps it interactive. */
export const SCREEN = { w: 1280, h: 800, scale: 0.68 };
export function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="relative shrink-0 overflow-hidden rounded-[20px] border border-[#e1e3e4] bg-white shadow-[0_10px_30px_rgba(0,10,20,0.08)]" style={{ width: SCREEN.w * SCREEN.scale, height: SCREEN.h * SCREEN.scale }}>
      <div className="absolute left-0 top-0 origin-top-left text-[#000a14]" style={{ width: SCREEN.w, height: SCREEN.h, transform: `scale(${SCREEN.scale})` }}>{children}</div>
    </div>
  );
}
