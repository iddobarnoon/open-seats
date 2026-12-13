"use client";

import { useEffect, useState } from "react";
import { pointsFor, startLabel, untilStart, type Listing } from "@/lib/listings";
import { useNow } from "@/lib/useNow";

/* The hold, as a bar stuck to the bottom of the listing. Seats stepper and price on top, "Hold my seat" full
   width ("Holding…" while it works). An advisory shows when the total is over the connected balance, without
   blocking. Once held, the bar turns into the held state: countdown, "Pay with Bilt Checkout", "Cancel hold". */
const BALANCE = 12480;

export default function Hold({ l }: { l: Listing }) {
  const now = useNow();
  const [qty, setQty] = useState(1);
  const [state, setState] = useState<"idle" | "holding" | "held">("idle");
  const [left, setLeft] = useState(600);
  const max = l.seats ?? 8;
  const pts = pointsFor(l.price) * qty;

  useEffect(() => {
    if (state !== "held") return;
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [state]);

  return (
    <div className="sticky bottom-0 mt-auto border-t border-line bg-white/95 px-5 pb-4 pt-3 backdrop-blur">
      {state === "held" ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="flex items-center gap-2">
              <i className="h-2 w-2 rounded-full bg-good" />
              <b className="font-semibold">{qty === 1 ? "Seat held" : `${qty} seats held`}</b>
              <span className="text-ink-3">· not paid yet</span>
            </span>
            <span className="font-mono text-[15px] tabular-nums">
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
            </span>
          </div>
          <button className="h-12 rounded-full bg-ink text-[15.5px] font-medium text-white">{l.price === 0 ? "Confirm free seat" : "Pay with Bilt Checkout"}</button>
          <button onClick={() => setState("idle")} className="h-8 text-[13.5px] text-ink-3">
            Cancel hold
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="flex flex-col">
              <span className="text-[17px] font-semibold tracking-[-0.01em]">{l.price === 0 ? "Free" : `${pts.toLocaleString()} pts`}</span>
              <span className="text-[12px] text-ink-3">{now ? `${startLabel(l, now)} · ${untilStart(l)}` : " "}</span>
            </span>
            <span className="flex items-center gap-2.5">
              <button aria-label="Fewer seats" disabled={qty <= 1} onClick={() => setQty(qty - 1)} className="h-9 w-9 rounded-full border border-line text-[17px] disabled:opacity-30">−</button>
              <span className="w-4 text-center text-[16px] tabular-nums">{qty}</span>
              <button aria-label="More seats" disabled={qty >= max} onClick={() => setQty(qty + 1)} className="h-9 w-9 rounded-full border border-line text-[17px] disabled:opacity-30">+</button>
            </span>
          </div>
          {pts > BALANCE && <p className="rounded-[10px] bg-[#fff6e5] px-3 py-2 text-[12.5px] text-[#7a5200]">More than your {BALANCE.toLocaleString()} points. You can still hold it.</p>}
          <button
            onClick={() => {
              setState("holding");
              setTimeout(() => setState("held"), 900);
            }}
            disabled={state === "holding"}
            className="h-12 rounded-full bg-ink text-[15.5px] font-medium text-white disabled:opacity-60"
          >
            {state === "holding" ? "Holding…" : "Hold my seat"}
          </button>
        </div>
      )}
    </div>
  );
}
