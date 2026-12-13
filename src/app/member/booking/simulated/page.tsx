"use client";

import { useEffect, useState } from "react";
import { Button, Card, Simulated } from "@/components/ui";
import { usd } from "@/lib/time";

// Stand-in for the Bilt-hosted checkout page, used ONLY when no staging
// credentials are configured. Clearly labelled; no card fields.
export default function SimulatedCheckout() {
  const [draftId, setDraftId] = useState<string | null>(null);
  const [d, setD] = useState<{ draft: { priceUsd: number; mode: string }; session: { title: string }; studio: { name: string } } | null>(null);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("draft");
    setDraftId(id);
    if (id) fetch(`/api/checkout/draft/${id}`).then((r) => r.json()).then(setD);
  }, []);

  if (!d) return <main className="p-10 t-body text-muted">Loading…</main>;
  if (d.draft.mode !== "simulated") return <main className="p-10 t-body">This checkout runs on Bilt staging.</main>;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-5">
      <Simulated what="Simulated checkout: set BILT_CHECKOUT_CLIENT_ID / SECRET to use Bilt staging" />
      <Card className="p-8">
        <p className="t-label text-muted">Order summary</p>
        <p className="t-h3 mt-2">{d.session.title}</p>
        <p className="t-small text-muted">{d.studio.name}</p>
        <p className="t-mono t-h2 mt-6">{usd(d.draft.priceUsd)}</p>
        <div className="mt-6 flex gap-2">
          <Button onClick={() => { window.location.href = `/member/booking/complete?draft=${draftId}`; }}>Pay (simulated)</Button>
          <Button variant="ghost" onClick={() => history.back()}>Cancel</Button>
        </div>
      </Card>
    </main>
  );
}
