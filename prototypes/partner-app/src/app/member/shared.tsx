"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Fragment, useState, type ReactNode } from "react";
import { buttonClass, ClassTile, Live, Simulated } from "@/components/ui";
import {
  CategoryGlyph, IconArrowUpRight, IconBell, IconHome, IconMic, IconPin, IconPlus, IconStore,
} from "@/components/icons";
import { pts, usd } from "@/lib/time";

export type Ctx = {
  connected: boolean; mcpError: string | null;
  balances: { points: number; biltCashUsd: number; unusedCreditsUsd: number; statusTier: string | null };
  sources: Record<"points" | "biltCashUsd" | "unusedCreditsUsd" | "statusTier" | "location", "bilt-mcp" | "simulated">;
  toolsUsed: string[]; readAt: number | null; home: { label: string; lat?: number; lng?: number };
};

export type ListingView = {
  listingId: string; studio: string; category: string; title: string; when: string; startsAt: string;
  distanceMi: number; pointsPrice: number; priceUsd: number; seatsLeft: number; neighborhood: string; cashPrice: number;
  lat?: number; lng?: number; studioId?: string;
};

export const CATEGORY: Record<string, { label: string; blurb: string }> = {
  fitness: { label: "Fitness", blurb: "A full-body class that's over before your coffee gets cold." },
  pottery: { label: "Pottery", blurb: "Hands in clay by the end of the first hour, no experience needed." },
  printmaking: { label: "Printmaking", blurb: "Pull your own prints and take them home the same night." },
  tufting: { label: "Tufting", blurb: "Make a small rug from scratch with a tufting gun and a lot of yarn." },
  cooking: { label: "Cooking", blurb: "Cook a full menu with a chef, then sit down and eat it." },
};
export const catLabel = (c: string) => CATEGORY[c]?.label ?? c;

/* ───────────── Frame: icon rail + feed + optional concierge panel ───────────── */

export type RailItem = { href: string; label: string; Icon: (p: { size?: number }) => React.ReactNode; match: (path: string) => boolean; group?: string; locked?: boolean };

const RAIL: RailItem[] = [
  { href: "/member/explore", label: "Explore near you", Icon: IconPin, match: (p) => p.startsWith("/member/explore") },
  { href: "/member", label: "Home", Icon: IconHome, match: (p) => p === "/member" },
  { href: "/member/chat", label: "Concierge", Icon: IconBell, match: (p) => p.startsWith("/member/chat") },
  { href: "/partner", label: "Studio dashboard", Icon: IconStore, match: (p) => p.startsWith("/partner") },
];

export function Rail({ items = RAIL, avatar = "ME", avatarTitle = "Simulated member", expandable = false }: { items?: RailItem[]; avatar?: string; avatarTitle?: string; expandable?: boolean }) {
  const path = usePathname();
  // Expandable: the rail opens over the page on hover or keyboard focus and shows each label (2026-12-13 review: "sidebar should open").
  const wide = expandable ? "group/rail transition-[width,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:w-60 hover:shadow-[0_16px_48px_rgba(0,10,20,0.12)] focus-within:w-60 focus-within:shadow-[0_16px_48px_rgba(0,10,20,0.12)]" : "";
  const label = expandable ? "whitespace-nowrap text-[14px] font-medium opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 group-focus-within/rail:opacity-100" : "sr-only";
  return (
    <nav aria-label="Main" className={`fixed inset-y-0 left-0 z-30 hidden w-20 flex-col overflow-hidden border-r border-hairline bg-surface py-6 md:flex ${wide}`}>
      <Link href="/" aria-label="Open Seats home" className="ml-[22px] grid h-9 w-9 shrink-0 grid-cols-2 gap-[2px] border-2 border-ink p-[2px]">
        <span className="bg-ink" /><span /><span /><span className="bg-ink" />
      </Link>
      <div className="mt-20 flex flex-col gap-2 px-[18px]">
        {items.map(({ href, label: name, Icon, match, group, locked }, i) => (
          <Fragment key={href}>
          {i > 0 && group !== items[i - 1]?.group && <span aria-hidden className="my-1 w-full border-t border-hairline" />}
          {group && group !== items[i - 1]?.group && (
            <span className={`h-4 pl-3 text-[12px] font-medium leading-4 text-muted ${expandable ? "w-[200px] whitespace-nowrap opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 group-focus-within/rail:opacity-100" : "w-11 text-center"}`}>{expandable ? group : ""}</span>
          )}
          <Link href={href} aria-label={`${name}${group ? ` (${group})` : ""}${locked ? ", with Neighborhood OS" : ""}`} title={`${group ? `${group}: ` : ""}${name}${locked ? " · with Neighborhood OS" : ""}`}
            className={`${locked ? "opacity-40" : ""} flex h-11 shrink-0 items-center gap-3 rounded-full px-[11px] transition-colors duration-200 ${expandable ? "w-11 group-hover/rail:w-[200px] group-focus-within/rail:w-[200px]" : "w-11"} ${match(path) ? "bg-secondary text-ink" : "text-primary hover:bg-secondary"}`}>
            <span className="shrink-0"><Icon /></span><span className={label}>{name}</span>
          </Link>
          </Fragment>
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-3 px-4">
        <span title={avatarTitle} className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-secondary text-[16px] font-medium text-ink">{avatar}</span>
          <span className={`${label} truncate`}>{avatarTitle}</span>
        </span>
      </div>
    </nav>
  );
}

/** Page frame. The side panel is fixed on the right on wide screens. */
export function MemberFrame({ children, panel, rail }: { children: ReactNode; panel?: ReactNode; rail?: ReactNode }) {
  return (
    <div className="min-h-screen bg-surface">
      {rail ?? <Rail />}
      <div className={`md:pl-20 ${panel ? "xl:pr-[396px]" : ""}`}>{children}</div>
      {panel && (
        <aside className="fixed inset-y-0 right-0 z-20 hidden w-[396px] flex-col gap-4 p-4 xl:flex">{panel}</aside>
      )}
    </div>
  );
}

/* ───────────── Concierge ───────────── */

export function ConciergeInput({ placeholder = "Ask anything…", onAsk, busy, label = "Ask your concierge" }: { placeholder?: string; onAsk?: (q: string) => void; busy?: boolean; label?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form className="flex h-[52px] items-center gap-2 rounded-full border border-hairline bg-surface pl-1.5 pr-4 shadow-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (!q.trim() || busy) return;
        if (onAsk) onAsk(q); else router.push(`/member/chat?q=${encodeURIComponent(q)}`);
        setQ("");
      }}>
      <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-ink"><IconPlus size={20} /></span>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={label}
        className="min-w-0 flex-1 bg-transparent text-[16px] text-ink outline-none placeholder:text-muted" />
      <button type="submit" aria-label="Send" disabled={busy} className="text-ink disabled:opacity-40"><IconMic size={20} /></button>
    </form>
  );
}

export function SuggestionChip({ children, onClick, href, icon }: { children: ReactNode; onClick?: () => void; href?: string; icon?: ReactNode }) {
  const cls = "inline-flex h-9 w-fit items-center gap-2 rounded-full bg-secondary px-4 text-[15px] text-ink transition-colors duration-200 hover:bg-secondary-hover";
  return href ? <Link href={href} className={cls}>{icon}{children}</Link> : <button onClick={onClick} className={cls}>{icon}{children}</button>;
}

export function ConciergeEmpty({ title = "Welcome back", sub = "Your concierge finds classes near your home and books them at a price the studio has locked." }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <span aria-hidden className="mb-2 text-[#9a9c9e]"><IconBell size={44} /></span>
      <p className="text-[20px] font-[460] tracking-[-0.3px] text-ink">{title}</p>
      <p className="max-w-[300px] t-body text-muted">{sub}</p>
      <p className="t-label text-subtle">Powered by Claude</p>
    </div>
  );
}

/** Right-hand panel: mini map on top, concierge chat card below. */
export function ConciergePanel({ listings, home, children, suggestions }: {
  listings: ListingView[]; home?: Ctx["home"]; children?: ReactNode; suggestions?: { label: string; q: string; category?: string }[];
}) {
  return (
    <>
      <Link href="/member/explore" aria-label="Open the map" className="relative block h-[170px] shrink-0 overflow-hidden rounded-[32px] border border-hairline">
        <MapView listings={listings} home={home} compact />
      </Link>
      <div className="flex min-h-0 flex-1 flex-col rounded-[32px] border border-hairline bg-surface p-4">
        <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-2">{children ?? <ConciergeEmpty />}</div>
        <div className="mt-4 flex flex-col gap-2">
          {(suggestions ?? []).map((s) => (
            <SuggestionChip key={s.q} href={`/member/chat?q=${encodeURIComponent(s.q)}`}
              icon={s.category ? <CategoryGlyph category={s.category} size={16} /> : undefined}>{s.label}</SuggestionChip>
          ))}
          <ConciergeInput />
        </div>
      </div>
    </>
  );
}

/* ───────────── Cards and rows ───────────── */

const Src = ({ s }: { s: "bilt-mcp" | "simulated" }) => (s === "bilt-mcp" ? <Live what="Bilt" /> : <Simulated what="simulated" />);

/** Balance strip: points, Bilt Cash, and this month's unused credits. */
export function CreditsTracker({ ctx, onRefresh }: { ctx: Ctx; onRefresh?: () => void }) {
  const b = ctx.balances;
  return (
    <div className="mo-fade-in flex flex-wrap items-center gap-x-10 gap-y-4 rounded-[32px] border border-hairline bg-surface px-7 py-6">
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 t-small text-muted">Points <Src s={ctx.sources.points} /></span>
        <span className="text-[28px] leading-none tracking-[-0.8px] text-ink tabular-nums">{b.points.toLocaleString()}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 t-small text-muted">Bilt Cash <Src s={ctx.sources.biltCashUsd} /></span>
        <span className="text-[28px] leading-none tracking-[-0.8px] text-ink tabular-nums">{usd(b.biltCashUsd)}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 t-small text-muted">This month <Src s={ctx.sources.unusedCreditsUsd} /></span>
        <span className="t-body text-ink">{usd(b.unusedCreditsUsd)} of credits unused</span>
      </div>
      <div className="ml-auto flex flex-col items-end gap-1.5">
        {ctx.connected ? (
          <>
            <Live what="Connected to Bilt (read-only)" />
            <span className="t-label text-muted">
              {ctx.readAt ? `Read ${new Date(ctx.readAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : ""}
              {onRefresh && <button className="ml-2 underline" onClick={onRefresh}>refresh</button>}
            </span>
          </>
        ) : (
          <>
            <a href="/api/auth/bilt/start" className={buttonClass("secondary")}>Connect Bilt account</a>
            <span className="t-label text-muted">Reads balances only. Never redeems or pays.</span>
          </>
        )}
        {ctx.mcpError && <span className="max-w-xs text-right t-label text-warning">{ctx.mcpError}</span>}
      </div>
    </div>
  );
}

/** White "View ↗" pill that floats on photos. */
export function PhotoPill({ href, children = "View" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-[15px] font-[460] text-ink shadow-md transition-transform duration-200 ease-out-expo hover:scale-[1.03] active:scale-[0.97]">
      {children}<IconArrowUpRight size={16} />
    </Link>
  );
}

/** Earn badge on a photo's corner ("1X / pts"). The earn rate is simulated. */
export function EarnBadge({ x = 1 }: { x?: number }) {
  return (
    <span title="Earn rate simulated" className="absolute -left-2 -top-2 z-10 flex flex-col items-center rounded-xl border border-hairline bg-surface px-2.5 py-1 leading-none shadow-[0_2px_8px_rgba(0,0,0,.12)]">
      <span className="text-[15px] italic text-ink">{x}X</span><span className="text-[11px] text-muted">pts</span>
    </span>
  );
}

/** Benefit-style card for one of the agent's picks: text on top, photo below. */
export function PickCard({ l, why, index = 0, onSwap }: { l: ListingView; why: string; index?: number; onSwap?: () => void }) {
  const href = `/member/booking/${l.listingId}`;
  return (
    <article className="mo-slide-up lift flex h-[360px] w-[296px] shrink-0 snap-start flex-col overflow-hidden rounded-[32px] border border-hairline bg-surface"
      style={{ "--i": index } as React.CSSProperties}>
      <div className="flex flex-1 flex-col gap-2 px-6 pt-6">
        <div className="flex items-center justify-between">
          <span className="text-ink"><CategoryGlyph category={l.category} size={24} /></span>
          {onSwap && <button onClick={onSwap} className="t-small text-muted underline-offset-2 hover:text-ink hover:underline">Swap</button>}
        </div>
        <h3 className="mt-2 line-clamp-2 text-[20px] font-[460] leading-[1.3] tracking-[-0.3px] text-ink">{l.title}</h3>
        <p className="line-clamp-3 t-body text-muted">{why}</p>
      </div>
      <ClassTile category={l.category} label={false} className="h-[150px] shrink-0"
        caption={<span className="tabular-nums">{pts(l.pointsPrice)} · {l.when}</span>}>
        <span className="absolute right-4 top-4"><PhotoPill href={href}>Book</PhotoPill></span>
      </ClassTile>
    </article>
  );
}

/** One studio in the explore list: photo with earn badge, details, and its class times as pills. */
export function StudioRow({ items, index = 0, compact = false }: { items: ListingView[]; index?: number; compact?: boolean }) {
  const l = items[0];
  const cheapest = items.reduce((a, b) => (b.pointsPrice < a.pointsPrice ? b : a));
  return (
    <article id={`studio-${l.studioId ?? l.studio}`} style={{ "--i": index } as React.CSSProperties}
      className={`mo-slide-up flex gap-6 border-b border-hairline ${compact ? "py-5" : "py-8"} last:border-b-0`}>
      <div className={`relative shrink-0 ${compact ? "w-[150px]" : "w-[280px]"}`}>
        <EarnBadge />
        <ClassTile category={l.category} label={false} className={`${compact ? "h-[110px]" : "h-[186px]"} rounded-2xl border border-hairline`} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="text-[20px] font-[460] leading-[1.3] tracking-[-0.3px] text-ink">{l.studio}</h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 t-body text-muted">
          <span className="inline-flex items-center gap-1"><IconPin size={15} />{l.neighborhood} ({l.distanceMi} mi)</span>
          <span className="inline-flex items-center gap-1.5"><CategoryGlyph category={l.category} size={15} />{catLabel(l.category)}</span>
        </p>
        <p className="t-blurb mt-3">{items.length > 1 ? `${l.title} and more.` : `${l.title}.`} {CATEGORY[l.category]?.blurb ?? ""}</p>
        {!compact && (
          <p className="mt-3 t-body text-muted">
            • Price locked at <span className="tabular-nums">{pts(cheapest.pointsPrice)}</span> (or {usd(cheapest.priceUsd)}), down from <s>{usd(cheapest.cashPrice)}</s>.
          </p>
        )}
        <div className={`mt-auto grid grid-cols-2 gap-3 ${compact ? "pt-3" : "pt-5"}`}>
          {items.slice(0, 2).map((x) => (
            <Link key={x.listingId} href={`/member/booking/${x.listingId}`}
              className={`${buttonClass("primary", "lg")} ${compact ? "" : "h-[44px] text-[16px]"}`}>{x.when}</Link>
          ))}
        </div>
      </div>
    </article>
  );
}

export function groupByStudio(listings: ListingView[]): ListingView[][] {
  const m = new Map<string, ListingView[]>();
  for (const l of listings) {
    const k = l.studioId ?? l.studio;
    m.set(k, [...(m.get(k) ?? []), l]);
  }
  return [...m.values()].sort((a, b) => a[0].distanceMi - b[0].distanceMi);
}

/* ───────────── Map ───────────── */

/** Stylized map in Bilt's muted style: grey land, white Manhattan grid, pale parks,
 *  and category-colored pins. Not a real basemap: street lines are decorative. */
export function MapView({ listings, home, compact = false, active }: {
  listings: ListingView[]; home?: Ctx["home"]; compact?: boolean; active?: string;
}) {
  const located = listings.filter((l) => l.lat != null && l.lng != null);
  const all = [...located.map((l) => ({ lat: l.lat!, lng: l.lng! })), ...(home?.lat != null ? [{ lat: home.lat, lng: home.lng! }] : [])];
  const lats = all.map((p) => p.lat), lngs = all.map((p) => p.lng);
  const pad = compact ? 0.3 : 0.15;
  const minLat = Math.min(...lats, 40.72), maxLat = Math.max(...lats, 40.73);
  const minLng = Math.min(...lngs, -73.99), maxLng = Math.max(...lngs, -73.98);
  const x = (lng: number) => `${(((lng - minLng) / (maxLng - minLng)) * (1 - 2 * pad) + pad) * 100}%`;
  const y = (lat: number) => `${(((maxLat - lat) / (maxLat - minLat)) * (1 - 2 * pad) + pad) * 100}%`;
  const seen = new Set<string>();
  const pins = located.filter((l) => { const k = l.studioId ?? l.studio; if (seen.has(k)) return false; seen.add(k); return true; });

  return (
    <div className="absolute inset-0 overflow-hidden bg-[var(--map-land)]">
      <svg aria-hidden className="absolute inset-0 h-full w-full">
        <defs>
          <pattern id={compact ? "grid-s" : "grid-l"} width="120" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(-29)">
            <line x1="0" y1="0" x2="120" y2="0" stroke="#fff" strokeWidth="3" />
            <line x1="0" y1="0" x2="0" y2="36" stroke="#fff" strokeWidth="7" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${compact ? "grid-s" : "grid-l"})`} />
      </svg>
      <div aria-hidden className="absolute left-[58%] top-[30%] h-[16%] w-[11%] rotate-[-29deg] rounded-lg bg-[var(--map-park)]" />
      <div aria-hidden className="absolute left-[16%] top-[72%] h-[10%] w-[15%] rotate-[-29deg] rounded-lg bg-[var(--map-park)]" />
      <div aria-hidden className="absolute inset-y-0 right-0 w-[10%] bg-[var(--map-water)]" style={{ clipPath: "polygon(45% 0, 100% 0, 100% 100%, 0 100%)" }} />
      {home?.lat != null && (
        <span title={`Home: ${home.label} (simulated)`} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: x(home.lng!), top: y(home.lat) }}>
          <span className="block h-4 w-4 rounded-full border-[3px] border-white bg-primary shadow-md" />
        </span>
      )}
      {pins.map((l) => {
        const on = active === (l.studioId ?? l.studio);
        const size = compact ? 28 : 36;
        return (
          <Pin key={l.listingId} href={compact ? undefined : `#studio-${l.studioId ?? l.studio}`} title={l.studio}
            className={`absolute z-10 -translate-x-1/2 -translate-y-full transition-transform duration-300 ease-spring ${on ? "scale-125" : "hover:scale-110"}`}
            style={{ left: x(l.lng!), top: y(l.lat!) }}>
            <span className="grid rotate-45 place-items-center rounded-full rounded-br-none border-2 border-white text-white shadow-md"
              style={{ width: size, height: size, background: `var(--pin-${l.category}, #586f85)` }}>
              <span className="-rotate-45"><CategoryGlyph category={l.category} size={compact ? 13 : 16} /></span>
            </span>
          </Pin>
        );
      })}
    </div>
  );
}

/** Pins are links on the full map; on the mini map (itself a link) they're plain spans. */
function Pin({ href, ...p }: { href?: string; title: string; className: string; style: React.CSSProperties; children: ReactNode }) {
  return href ? <a href={href} {...p} /> : <span {...p} />;
}
