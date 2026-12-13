"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Simulated } from "@/components/ui";
import { ClassCard, CreditsTracker, MemberNav, type Ctx, type ListingView } from "./shared";

type PlanResp = {
  context: Ctx;
  plan: { message: string; reasoning: string; by: "claude" | "rules"; picks: { listingId: string; why: string; listing?: ListingView }[] };
  pool: ListingView[];
};

export default function MemberPlan() {
  const router = useRouter();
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

  return (
    <>
      <MemberNav active="plan" />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-5 pb-24 pt-10">
        {notice && <Card className="px-5 py-3 t-small">{notice}</Card>}
        {!data ? (
          <p className="t-body text-muted">Reading your balance and this week&apos;s open seats…</p>
        ) : (
          <>
            <CreditsTracker ctx={data.context} onRefresh={refresh} />

            <section className="map-bg -mx-5 flex flex-col items-center px-5 py-16 text-center">
              <p className="t-label text-muted">Your Open Seats agent{data.plan.by === "claude" ? " · Claude" : ""}</p>
              <p className="mo-slide-up t-display mt-3 max-w-3xl">{data.plan.message}</p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                <Button size="lg" onClick={bookAll} disabled={!picks.length}>Book all</Button>
                <Button size="lg" variant="secondary" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Why these?"}</Button>
                </div>
              <div className="mt-4 flex items-center gap-2">
                <span className="t-label text-muted">Home: {data.context.home.label}</span>
                <Simulated what="Location simulated" />
              </div>
              {open && (
                <div className="mt-6 max-w-2xl rounded-2xl bg-secondary p-5 text-left t-small">
                  <p>{data.plan.reasoning}</p>
                  <p className="mt-2 text-muted">
                    Chosen from {data.pool.length} live listings using your balance, class time, distance and category mix.
                    {data.plan.by === "rules" ? " (Rule-based: no ANTHROPIC_API_KEY.)" : ""}
                  </p>
                </div>
              )}
            </section>

            {picks.length === 0 ? (
              <Card className="p-6 t-body text-muted">
                No open seats posted near you yet. When a studio approves a fill, seats show up here.
              </Card>
            ) : (
              <div className="grid gap-x-6 gap-y-12 md:grid-cols-3">
                {picks.map((p, i) => (
                  <ClassCard key={p.listing.listingId} index={i} l={p.listing} why={p.why}
                    action={<Button variant="secondary" onClick={() => swap(i)}>Swap one</Button>} />
                ))}
              </div>
            )}
            <p className="t-legal">Studios and classes are simulated data. Prices are locked by the studio until class time.</p>
          </>
        )}
      </main>
    </>
  );
}
