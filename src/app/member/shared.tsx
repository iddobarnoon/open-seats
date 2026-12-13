"use client";

import Link from "next/link";
import { ArrowLink, Badge, buttonClass, Card, ClassTile, Live, Simulated, TopNav } from "@/components/ui";
import { pts, usd } from "@/lib/time";

export type Ctx = {
  connected: boolean; mcpError: string | null;
  balances: { points: number; biltCashUsd: number; unusedCreditsUsd: number; statusTier: string | null };
  sources: Record<"points" | "biltCashUsd" | "unusedCreditsUsd" | "statusTier" | "location", "bilt-mcp" | "simulated">;
  toolsUsed: string[]; readAt: number | null; home: { label: string };
};

export type ListingView = {
  listingId: string; studio: string; category: string; title: string; when: string; startsAt: string;
  distanceMi: number; pointsPrice: number; priceUsd: number; seatsLeft: number; neighborhood: string; cashPrice: number;
};

export function MemberNav({ active }: { active: "plan" | "chat" | "booking" }) {
  return (
    <TopNav app="Member" links={[
      { href: "/member", label: "Plan", active: active === "plan" },
      { href: "/member/chat", label: "Ask", active: active === "chat" },
    ]} cta={{ href: "/partner", label: "Studio dashboard" }} />
  );
}

const Src = ({ s }: { s: "bilt-mcp" | "simulated" }) => (s === "bilt-mcp" ? <Live what="Bilt" /> : <Simulated what="simulated" />);

/** Top strip: points, Bilt Cash, and this month's unused credits. */
export function CreditsTracker({ ctx, onRefresh }: { ctx: Ctx; onRefresh?: () => void }) {
  const b = ctx.balances;
  return (
    <Card className="mo-fade-in p-6">
      <div className="flex flex-wrap items-start gap-x-10 gap-y-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 t-label text-muted">Points <Src s={ctx.sources.points} /></span>
          <span className="t-mono text-[28px] leading-none tracking-[-0.9px]">{b.points.toLocaleString()}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 t-label text-muted">Bilt Cash <Src s={ctx.sources.biltCashUsd} /></span>
          <span className="t-mono text-[28px] leading-none tracking-[-0.9px]">{usd(b.biltCashUsd)}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 t-label text-muted">This month <Src s={ctx.sources.unusedCreditsUsd} /></span>
          <span className="t-body"><span className="t-mono">{usd(b.unusedCreditsUsd)}</span> of this month&apos;s credits unused</span>
        </div>
        <div className="ml-auto flex flex-col items-end gap-2">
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
              <a href="/api/auth/bilt/start" className={buttonClass()}>Connect Bilt account</a>
              <span className="t-label text-muted">Reads balances only. Never redeems or pays.</span>
            </>
          )}
          {ctx.mcpError && <span className="max-w-xs text-right t-label text-warning">{ctx.mcpError}</span>}
        </div>
      </div>
    </Card>
  );
}

export function ClassCard({ l, why, action, index = 0 }: { l: ListingView; why?: string; action?: React.ReactNode; index?: number }) {
  const href = `/member/booking/${l.listingId}`;
  return (
    <article className="mo-slide-up flex flex-col gap-4" style={{ "--i": index } as React.CSSProperties}>
      <ClassTile category={l.category} className="lift aspect-[4/3] rounded-[var(--radius-tile)]"
        caption={l.when} meta={`${l.distanceMi} mi`}>
        <span className="absolute right-5 top-5"><Badge tone="dark">🔒 Price locked</Badge></span>
        <ArrowLink href={href} label={`Book ${l.title}`} className="absolute bottom-12 right-5" />
      </ClassTile>
      <div className="flex items-start justify-between gap-4 px-1">
        <div>
          <p className="t-h2">{l.title}</p>
          <p className="t-small mt-1 text-muted">{l.studio} · {l.neighborhood} · {l.seatsLeft} left</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="t-mono t-h3 text-ink">{pts(l.pointsPrice)}</p>
          <p className="t-label text-muted">or {usd(l.priceUsd)} · <s>{usd(l.cashPrice)}</s></p>
        </div>
      </div>
      {why && <p className="t-small px-1 text-muted">{why}</p>}
      <div className="flex gap-2 px-1">
        <Link href={href} className={buttonClass()}>Book</Link>
        {action}
      </div>
    </article>
  );
}
