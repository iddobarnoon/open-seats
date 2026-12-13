"use client";

import { useState } from "react";
import { L, LastMinute, Say, Shell, Status, Thumb, You, price } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";

/* Direction C · Sheets over the chat. The thread stays light: short rows, a compare card when you're choosing, a
   small map. Anything with depth (details, picking a spot, the hold) opens as a sheet over the chat, never a new page
   (Kaya, Dec 12: "when you press like a certain option, like, it takes you out of the chat"). Close the sheet and the
   result lands back in the thread. */

const IDS = ["reformer-9", "wheel-101", "sauna-social"];

function Sheet({ id, onClose, onHeld }: { id: string; onClose: () => void; onHeld: (spot: string) => void }) {
  const l = L(id);
  const [spot, setSpot] = useState<string | null>(null);
  const spots = Array.from({ length: 12 }, (_, i) => `R${i + 1}`);
  const taken = new Set(["R2", "R3", "R6", "R7", "R8", "R10", "R11", "R12", "R1", "R4"]);
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/30" onClick={onClose}>
      <div className="max-h-[82%] overflow-y-auto rounded-t-[32px] bg-white pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line" />
        <div className="relative mx-4 mt-3 h-[130px] overflow-hidden rounded-[12px]"><Art l={l} /></div>
        <div className="flex flex-col gap-3 px-4 pt-3">
          <div>
            <div className="text-[18px] font-medium leading-tight">{l.title}</div>
            <div className="text-[13px] text-ink-2">{l.merchant} · {l.neighborhood} · {price(l)}</div>
          </div>
          <LastMinute>Last-minute · starts in {l.startsIn}h{l.seats ? ` · ${l.seats} left` : ""}</LastMinute>
          <p className="font-serif text-[15px] italic leading-snug">{l.description}</p>
          <div className="text-[13px] font-medium">Pick your spot</div>
          <div className="grid grid-cols-6 gap-1.5">
            {spots.map((s) => (
              <button key={s} disabled={taken.has(s)} onClick={() => setSpot(s)}
                className={`h-9 rounded-[8px] text-[12px] ${taken.has(s) ? "bg-soft text-ink-3/50" : spot === s ? "bg-ink text-white" : "border border-line"}`}>{s}</button>
            ))}
          </div>
          <button disabled={!spot} onClick={() => spot && onHeld(spot)} className="h-11 rounded-full bg-ink text-[14.5px] font-medium text-white disabled:opacity-30">
            {spot ? `Hold my seat · ${spot}` : "Pick a spot to hold"}
          </button>
          <p className="text-center text-[12px] text-ink-3">Holding is free for 10 minutes. You pay on Bilt Checkout.</p>
        </div>
      </div>
    </div>
  );
}

export default function DirectionC() {
  const [open, setOpen] = useState<string | null>(null);
  const [held, setHeld] = useState<{ id: string; spot: string } | null>(null);
  const [compared, setCompared] = useState(false);
  return (
    <Shell title="C · Sheets over the chat" sheet={open ? <Sheet id={open} onClose={() => setOpen(null)} onHeld={(spot) => { setHeld({ id: open, spot }); setOpen(null); }} /> : null}>
      <You>something to do tonight, not too far</You>
      <Status>3 open near Greenpoint tonight</Status>
      <Say>Three seats opened up nearby. Tap one to see it.</Say>
      <div className="overflow-hidden rounded-[12px] border border-line">
        {IDS.map((id, i) => {
          const l = L(id);
          return (
            <button key={id} onClick={() => setOpen(id)} className={`flex w-full items-center gap-3 p-3 text-left ${i ? "border-t border-line" : ""}`}>
              <Thumb l={l} className="h-11 w-11" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-medium">{l.title}</span>
                <span className="block text-[12.5px] text-ink-2">{l.neighborhood} · {price(l)}</span>
              </span>
              <span className="text-ink-3">›</span>
            </button>
          );
        })}
      </div>
      <div className="relative h-[110px] overflow-hidden rounded-[12px] border border-line bg-subtle">
        <svg viewBox="0 0 360 110" className="absolute inset-0 h-full w-full text-white"><path d="M0 30h360M0 75h360M60 0v110M170 0v110M280 0v110M0 0l360 110" stroke="currentColor" strokeWidth="6" /></svg>
        {[[70, 40, "Still Point"], [190, 62, "Kiln & Co."], [290, 28, "Bathhouse Row"]].map(([x, y, n]) => (
          <span key={n as string} className="absolute -translate-x-1/2 rounded-full bg-ink px-2 py-0.5 text-[11px] font-medium text-white" style={{ left: x as number, top: y as number }}>{n}</span>
        ))}
        <span className="absolute bottom-2 right-2 rounded-full bg-white px-2.5 py-1 text-[11.5px]">Open map</span>
      </div>
      {!compared ? (
        <button onClick={() => setCompared(true)} className="self-end rounded-[24px] bg-ink px-5 py-3 text-[16px] text-white">which one should i do?</button>
      ) : (
        <>
          <You>which one should i do?</You>
          <Say>Side by side. I&rsquo;d go with Still Point if you want to be home early.</Say>
          <div className="grid grid-cols-3 overflow-hidden rounded-[12px] border border-line text-[12.5px]">
            {IDS.map((id, i) => {
              const l = L(id);
              return (
                <button key={id} onClick={() => setOpen(id)} className={`flex flex-col gap-1.5 p-2.5 text-left ${i ? "border-l border-line" : ""} ${i === 0 ? "bg-soft" : ""}`}>
                  <span className="font-medium leading-tight">{l.merchant}</span>
                  <span className="text-ink-3">Starts</span><span>in {l.startsIn}h</span>
                  <span className="text-ink-3">Price</span><span>${l.price}</span>
                  <span className="text-ink-3">Seats</span><span>{l.seats ?? "?"} left</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {held && (
        <div className="rounded-[12px] border border-ink p-3">
          <div className="text-[12px] font-medium text-good">Held · not paid yet</div>
          <div className="text-[14px] font-medium">{L(held.id).merchant} · spot {held.spot}</div>
          <div className="mt-2 flex gap-2">
            <button className="h-9 flex-1 rounded-full bg-ink text-[13.5px] font-medium text-white">Review held order</button>
            <button onClick={() => setHeld(null)} className="h-9 rounded-full border border-line px-4 text-[13.5px]">Cancel hold</button>
          </div>
        </div>
      )}
    </Shell>
  );
}
