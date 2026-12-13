"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, Live, Simulated } from "@/components/ui";
import { pts, usd } from "@/lib/time";
import { MemberNav } from "../../shared";

type Done = {
  draft: { mode: string; pointsUsed: number; biltCashUsed: number; cardUsd: number; priceUsd: number };
  session: { title: string }; studio: { id: string; name: string; neighborhood: string }; when: string;
  booking: { id: string; isNewCustomer: boolean } | null;
};

export default function Complete() {
  const [d, setD] = useState<Done | null>(null);
  const [state, setState] = useState<"checking" | "pending" | "done" | "error">("checking");
  const [msg, setMsg] = useState("");
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const draftId = sp.get("draft");
    const sessionId = sp.get("sessionId") ?? undefined;
    let tries = 0;
    async function check() {
      const r = await fetch("/api/checkout/complete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ draftId, sessionId }) });
      const j = await r.json();
      if (!r.ok) { setState("error"); setMsg(j.error); return; }
      if (j.pending) {
        // Bilt can redirect a moment before the session read shows COMPLETED.
        if (++tries < 6) { setState("pending"); setTimeout(check, 2000); } else { setState("error"); setMsg(`Payment status: ${j.status}`); }
        return;
      }
      setD(j); setState("done");
      const q = (sessionStorage.getItem("os_queue") ?? "").split(",").filter(Boolean);
      if (q.length) { setNext(q[0]); sessionStorage.setItem("os_queue", q.slice(1).join(",")); }
    }
    check();
  }, []);

  const earned = d ? Math.round(d.draft.cardUsd) : 0;
  return (
    <>
      <MemberNav active="booking" />
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-10">
        {state === "checking" || state === "pending" ? (
          <Card className="p-8 t-body text-muted">Confirming your payment with Bilt Checkout…</Card>
        ) : state === "error" ? (
          <Card className="p-8"><p className="t-h3">We couldn&apos;t confirm that booking.</p><p className="mt-2 t-small text-muted">{msg}</p></Card>
        ) : d && (
          <Card className="p-8">
            <p className="t-label text-muted">You&apos;re booked</p>
            <h1 className="t-h1 mt-2">{d.session.title}</h1>
            <p className="t-body text-muted">{d.studio.name} · {d.when}</p>
            <div className="mt-6 grid grid-cols-3 gap-4 rounded-2xl bg-secondary p-4 t-small">
              <div><p className="text-muted">Points</p><p className="t-mono">{pts(d.draft.pointsUsed)}</p></div>
              <div><p className="text-muted">Bilt Cash</p><p className="t-mono">{usd(d.draft.biltCashUsed)}</p></div>
              <div><p className="text-muted">Card</p><p className="t-mono">{usd(d.draft.cardUsd)}</p></div>
            </div>
            <p className="mt-6 t-h2">+<span className="t-mono">{earned}</span> points earned</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {d.draft.mode === "bilt-staging" ? <Live what="Paid via Bilt Checkout · staging" /> : <Simulated what="Checkout simulated (no staging credentials)" />}
              <Simulated what="earn rate simulated" />
            </div>
            <div className="mt-8 flex gap-3">
              {next ? (
                <Link href={`/member/booking/${next}`} className="inline-flex h-[34px] items-center rounded-full bg-primary px-4 t-small font-[460] text-on-primary">Book the next class</Link>
              ) : (
                <Link href="/member" className="inline-flex h-[34px] items-center rounded-full bg-primary px-4 t-small font-[460] text-on-primary">Back to my plan</Link>
              )}
              <Link href={`/partner/results?studio=${d.studio.id}`} className="inline-flex h-[34px] items-center rounded-full bg-secondary px-4 t-small font-[460]">Studio dashboard (demo) →</Link>
            </div>
          </Card>
        )}
      </main>
    </>
  );
}
