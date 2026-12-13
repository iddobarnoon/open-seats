"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ClassTile, Simulated } from "@/components/ui";
import { CategoryGlyph, IconBell, IconChevron } from "@/components/icons";
import {
  CATEGORY, catLabel, ConciergePanel, CreditsTracker, MemberFrame, PickCard, type Ctx, type ListingView,
} from "./shared";

type PlanResp = {
  context: Ctx;
  plan: { message: string; reasoning: string; by: "claude" | "rules"; picks: { listingId: string; why: string; listing?: ListingView }[] };
  pool: ListingView[];
};

const SUGGESTIONS = [
  { label: "Something creative Thursday", q: "Find me something creative Thursday under 3,000 points", category: "pottery" },
  { label: "Evening fitness this week", q: "Any evening fitness classes this week?", category: "fitness" },
];

export default function MemberHome() {
  const router = useRouter();
  const rail = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<PlanResp | null>(null);
  const [picks, setPicks] = useState<{ listing: ListingView; why: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch("/api/member/plan");
    const d: PlanResp = await r.json();
    setData(d);
    setPicks(d.plan.picks.filter((p) => p.listing).map((p) => ({ listing: p.listing!, why: p.why })));
  }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("bilt");
    if (p) setNotice(p === "connected" ? "Bilt account connected. Balances now come from Bilt." : `Couldn't connect Bilt: ${p}`);
    load();
  }, [load]);

  async function refresh() {
    await fetch("/api/member/context?refresh=1");
    load();
  }

  function swap(i: number) {
    if (!data) return;
    const used = new Set(picks.map((p) => p.listing.listingId));
    const cats = new Set(picks.filter((_, j) => j !== i).map((p) => p.listing.category));
    const next = data.pool.find((l) => !used.has(l.listingId) && !cats.has(l.category)) ?? data.pool.find((l) => !used.has(l.listingId));
    if (!next) { setNotice("No other open seats this week yet."); return; }
    setPicks((ps) => ps.map((p, j) => (j === i ? { listing: next, why: `Swapped in: ${next.when}, ${next.distanceMi} mi away` } : p)));
  }

  function bookAll() {
    const ids = picks.map((p) => p.listing.listingId);
    if (!ids.length) return;
    router.push(`/member/booking/${ids[0]}?queue=${ids.slice(1).join(",")}`);
  }

  const scroll = (dir: 1 | -1) => rail.current?.scrollBy({ left: dir * 320, behavior: "smooth" });
  const counts = new Map<string, number>();
  for (const l of data?.pool ?? []) counts.set(l.category, (counts.get(l.category) ?? 0) + 1);

  const agent = data && (
    <div className="flex flex-col gap-4 py-2">
      <p className="flex items-center gap-2 t-small text-muted"><IconBell size={16} />Your concierge{data.plan.by === "claude" ? " · Claude" : ""}</p>
      <p className="text-[18px] leading-[1.45] tracking-[-0.2px] text-ink">{data.plan.message}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={bookAll} disabled={!picks.length}>Book all {picks.length}</Button>
        <Button size="lg" variant="secondary" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Why these?"}</Button>
      </div>
      {open && (
        <div className="t-body text-muted">
          <p className="text-ink">{data.plan.reasoning}</p>
          <p className="mt-2">Chosen from {data.pool.length} live listings using your balance, class time, distance and category mix.
            {data.plan.by === "rules" ? " (Rule-based: no ANTHROPIC_API_KEY.)" : ""}</p>
        </div>
      )}
    </div>
  );

  return (
    <MemberFrame panel={<ConciergePanel listings={data?.pool ?? []} home={data?.context.home} suggestions={SUGGESTIONS}>{agent}</ConciergePanel>}>
      <main className="mx-auto flex w-full max-w-[760px] flex-col gap-14 px-6 pb-24 pt-14">
        {notice && <p className="rounded-full bg-secondary px-5 py-2.5 t-small">{notice}</p>}
        {!data ? (
          <p className="t-body text-muted">Reading your balance and this week&apos;s open seats…</p>
        ) : (
          <>
            <section className="flex flex-col gap-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h1 className="t-h2">Your classes this week</h1>
                  <p className="mt-1 t-lead">Curated by your concierge</p>
                </div>
                <div className="flex gap-2">
                  <button aria-label="Previous" onClick={() => scroll(-1)} className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-muted hover:text-ink"><IconChevron dir="left" size={18} /></button>
                  <button aria-label="Next" onClick={() => scroll(1)} className="grid h-9 w-9 place-items-center rounded-full bg-secondary text-ink hover:bg-secondary-hover"><IconChevron size={18} /></button>
                </div>
              </div>
              {picks.length === 0 ? (
                <p className="rounded-[32px] border border-hairline p-6 t-body text-muted">No open seats posted near you yet. When a studio approves a fill, seats show up here.</p>
              ) : (
                <div className="relative -mx-6">
                  <div ref={rail} className="flex snap-x gap-6 overflow-x-auto px-6 pb-4 pt-1 [scrollbar-width:none]">
                    {picks.map((p, i) => <PickCard key={p.listing.listingId} l={p.listing} why={p.why} index={i} onSwap={() => swap(i)} />)}
                  </div>
                  <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-surface to-transparent" />
                </div>
              )}
              {/* Below xl there is no side panel, so the concierge's note shows here. */}
              <div className="rounded-[32px] border border-hairline px-6 py-4 xl:hidden">{agent}</div>
            </section>

            <section className="flex flex-col gap-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="t-h2">Your balance</h2>
                <span className="flex items-center gap-2 t-small text-muted">Home: {data.context.home.label}<Simulated what="simulated" /></span>
              </div>
              <CreditsTracker ctx={data.context} onRefresh={refresh} />
            </section>

            <section className="flex flex-col gap-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="t-h2">Classes by type</h2>
                <Link href="/member/chat" className="inline-flex h-11 items-center gap-2 rounded-full bg-secondary px-5 text-[16px] text-ink hover:bg-secondary-hover">
                  <IconBell size={18} />Ask concierge
                </Link>
              </div>
              <p className="-mt-2 t-lead">Your concierge books the seat at a locked price, and the studio fills a spot that would have gone empty.</p>
              <div className="flex gap-5 overflow-x-auto pb-2 [scrollbar-width:none]">
                {Object.keys(CATEGORY).map((c, i) => (
                  <Link key={c} href={`/member/explore?cat=${c}`} className="mo-slide-up group flex w-[96px] shrink-0 flex-col items-center gap-2 text-center"
                    style={{ "--i": i } as React.CSSProperties}>
                    <ClassTile category={c} label={false} className="grid h-[88px] w-[88px] place-items-center rounded-[22px] transition-transform duration-300 ease-out group-hover:-translate-y-1">
                      <span className="relative text-white"><CategoryGlyph category={c} size={30} /></span>
                    </ClassTile>
                    <span className="text-[14px] font-[460] leading-[1.3] text-ink">{catLabel(c)}<br /><span className="font-normal text-muted">{counts.get(c) ?? 0} open</span></span>
                  </Link>
                ))}
              </div>
            </section>

            <p className="t-legal">Studios and classes are simulated data. Prices are locked by the studio until class time.</p>
          </>
        )}
      </main>
    </MemberFrame>
  );
}
