"use client";

import { use, useEffect, useMemo, useState } from "react";
import { Button, Card, ClassTile, Live, Simulated } from "@/components/ui";
import { pts, usd, POINT_VALUE_USD } from "@/lib/time";
import { CreditsTracker, MemberNav, type Ctx, type ListingView } from "../../shared";

const r2 = (n: number) => Math.round(n * 100) / 100;

export default function Booking({ params }: { params: Promise<{ listingId: string }> }) {
  const { listingId } = use(params);
  const [d, setD] = useState<{ listing: ListingView; context: Ctx } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [points, setPoints] = useState(0);
  const [cash, setCash] = useState(0);
  const [busy, setBusy] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setCancelled(sp.get("cancelled") === "1");
    const q = sp.get("queue");
    if (q !== null) sessionStorage.setItem("os_queue", q);
    fetch(`/api/member/listings/${listingId}`).then(async (r) => {
      const j = await r.json();
      if (!r.ok) { setErr(j.error); return; }
      setD(j);
      // Default: points first, then Bilt Cash, then card.
      const price = j.listing.priceUsd as number;
      const p = Math.min(j.listing.pointsPrice, Math.floor(j.context.balances.points / 100) * 100);
      const rest = r2(price - p * POINT_VALUE_USD);
      setPoints(p);
      setCash(r2(Math.min(rest, j.context.balances.biltCashUsd)));
    });
  }, [listingId]);

  const price = d?.listing.priceUsd ?? 0;
  const card = useMemo(() => r2(Math.max(0, price - points * POINT_VALUE_USD - cash)), [price, points, cash]);
  const earned = Math.round(card); // simulated earn rate: 1 pt per $1 on the card portion

  async function checkout() {
    if (!d) return;
    setBusy(true); setErr(null);
    const r = await fetch("/api/checkout", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ listingId, split: { points, biltCashUsd: cash, cardUsd: card } }),
    });
    const j = await r.json();
    if (!r.ok) { setErr(j.error); setBusy(false); return; }
    window.location.href = j.checkoutUrl;
  }

  if (err && !d) return (<><MemberNav active="booking" /><main className="mx-auto max-w-3xl px-5 py-8"><Card className="p-6 t-body">{err}</Card></main></>);
  if (!d) return (<><MemberNav active="booking" /><main className="mx-auto max-w-3xl px-5 py-8 t-body text-muted">Loading…</main></>);
  const l = d.listing;
  const b = d.context.balances;
  const maxPts = Math.min(l.pointsPrice, Math.floor(b.points / 100) * 100);

  return (
    <>
      <MemberNav active="booking" />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-5 pb-24 pt-10">
        <CreditsTracker ctx={d.context} />
        {cancelled && <Card className="px-5 py-3 t-small">Checkout was cancelled. Your price is still locked.</Card>}

        <ClassTile category={l.category} caption={l.when} meta={`${l.distanceMi} mi away`}
          className="mo-slide-up aspect-[21/9] rounded-[var(--radius-tile)] shadow-float" />
        <Card className="mo-slide-up p-10" >
          <p className="t-label text-muted">Confirm your seat</p>
          <h1 className="t-h1 mt-2">{l.title}</h1>
          <p className="t-body text-muted">{l.studio} · {l.when} · {l.distanceMi} mi away</p>
          <div className="mt-6 flex items-center justify-between rounded-[var(--radius-inset)] bg-secondary p-5">
            <div>
              <p className="t-label text-muted">Locked price</p>
              <p className="t-mono t-h2">{pts(l.pointsPrice)} <span className="t-body text-muted">= {usd(l.priceUsd)}</span></p>
            </div>
            <p className="max-w-[220px] text-right t-label text-muted">Set by the studio and held until class time. Usually {usd(l.cashPrice)}.</p>
          </div>

          <h2 className="t-h3 mt-8">How you&apos;ll pay</h2>
          <div className="mt-4 flex flex-col gap-5">
            <label className="flex flex-col gap-2">
              <span className="flex justify-between t-small"><span>Points</span><span className="t-mono">{points.toLocaleString()} pts · {usd(points * POINT_VALUE_USD)}</span></span>
              <input type="range" className="accent-[#202223]" min={0} max={maxPts} step={100} value={points}
                onChange={(e) => { const p = Number(e.target.value); setPoints(p); setCash((c) => r2(Math.min(c, Math.max(0, price - p * POINT_VALUE_USD)))); }} />
            </label>
            <label className="flex flex-col gap-2">
              <span className="flex justify-between t-small"><span>Bilt Cash</span><span className="t-mono">{usd(cash)}</span></span>
              <input type="range" className="accent-[#202223]" min={0} max={r2(Math.min(b.biltCashUsd, Math.max(0, price - points * POINT_VALUE_USD)))} step={0.25} value={cash}
                onChange={(e) => setCash(Number(e.target.value))} />
            </label>
            <div className="flex justify-between t-small"><span>Card</span><span className="t-mono">{usd(card)}</span></div>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4 t-small">
            <span className="text-muted">Points you&apos;ll earn</span>
            <span className="flex items-center gap-2"><span className="t-mono">+{earned}</span><Simulated what="earn rate simulated" /></span>
          </div>
          {err && <p className="mt-4 t-small text-warning">{err}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button size="lg" disabled={busy} onClick={checkout}>{busy ? "Opening Bilt Checkout…" : "Continue to Bilt Checkout"}</Button>
            <Live what="Bilt Checkout · staging" />
          </div>
          <p className="mt-3 t-label text-muted">
            Bilt Checkout takes the payment in staging (no real money). Your split is sent with the order; Bilt&apos;s page has the final say on tenders.
          </p>
        </Card>
      </main>
    </>
  );
}
