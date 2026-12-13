"use client";

import { useMemo, useState } from "react";
import { Chips, L, Say, Shell, Status, Thumb, Why, price } from "@/components/directions/Kit";

/* Direction B · Ask less, know more. The concierge starts from what Bilt already knows (home, past bookings) and
   asks only what's missing (Kaya's form screenshot, Dec 12, reworked: prefilled, chips not lists, one card). The
   button shows what you'll get as you tap. One toggle turns the search into a watch: the member's own words become
   lasting zero-party data (Salesforce article Kaya shared, Dec 12). */

const WHERE = ["Near home", "Near work", "Where I am now"];
const WHAT = ["Pilates", "Hot yoga", "Strength", "Cycling", "Barre", "Pottery", "Anything"];
const WHEN = ["Tonight", "Tomorrow AM", "This weekend"];

function count(where: string, what: string[], when: string) {
  let n = what.includes("Anything") ? 9 : what.length * 2 + 1;
  if (when === "This weekend") n += 3;
  if (where === "Where I am now") n -= 1;
  return Math.max(1, n);
}

export default function DirectionB() {
  const [where, setWhere] = useState("Near home");
  const [what, setWhat] = useState<string[]>(["Pilates"]);
  const [when, setWhen] = useState("Tonight");
  const [watch, setWatch] = useState(true);
  const [done, setDone] = useState(false);
  const [editing, setEditing] = useState<"where" | "what" | "when" | null>(null);
  const n = useMemo(() => count(where, what, when), [where, what, when]);
  const summary = `${what.join(", ")} · ${where.toLowerCase()} · ${when.toLowerCase()}`;

  const row = (key: "where" | "what" | "when", label: string, value: string) => (
    <button onClick={() => setEditing(editing === key ? null : key)} className="flex items-center justify-between border-t border-line py-2.5 text-left text-[14px] first:border-t-0">
      <span className="text-ink-3">{label}</span>
      <span className="font-medium">{value} <span className="text-ink-3">›</span></span>
    </button>
  );

  return (
    <Shell title="B · Ask less, know more">
      <Say>Hi Kaya. Here&rsquo;s what I&rsquo;d look for, based on your last few bookings. Change anything, or just go.</Say>
      {!done ? (
        <div className="flex flex-col rounded-[12px] border border-line bg-white p-3">
          {row("where", "Where", where === "Near home" ? "Near home · Greenpoint" : where)}
          {editing === "where" && <div className="pb-3"><Chips options={WHERE} picked={[where]} onPick={(o) => { setWhere(o); setEditing(null); }} /></div>}
          {row("what", "What", what.join(", "))}
          {editing === "what" && (
            <div className="pb-3">
              <Chips multi options={WHAT} picked={what} onPick={(o) => setWhat((w) => (o === "Anything" ? ["Anything"] : w.includes(o) ? (w.length > 1 ? w.filter((x) => x !== o) : w) : [...w.filter((x) => x !== "Anything"), o]))} />
            </div>
          )}
          {row("when", "When", when)}
          {editing === "when" && <div className="pb-3"><Chips options={WHEN} picked={[when]} onPick={(o) => { setWhen(o); setEditing(null); }} /></div>}
          <label className="flex items-center justify-between border-t border-line py-2.5 text-[14px]">
            <span>Tell me when more open up</span>
            <button onClick={() => setWatch(!watch)} className={`relative h-6 w-10 rounded-full ${watch ? "bg-ink" : "bg-line"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${watch ? "left-[18px]" : "left-0.5"}`} />
            </button>
          </label>
          <button onClick={() => setDone(true)} className="mt-1 h-11 rounded-full bg-ink text-[14.5px] font-medium text-white">Show {n} classes</button>
        </div>
      ) : (
        <>
          <button onClick={() => setDone(false)} className="flex items-center justify-between rounded-full bg-soft px-4 py-2 text-[13px]">
            <span className="truncate">{summary}</span><span className="text-ink-3">Edit</span>
          </button>
          <Status>{n} open · soonest first</Status>
          {["reformer-9", "wheel-101", "sauna-social"].map((id) => {
            const l = L(id);
            return (
              <div key={id} className="flex gap-3 rounded-[12px] border border-line p-3">
                <Thumb l={l} className="h-14 w-14" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-medium">{l.title}</div>
                  <div className="text-[12.5px] text-ink-2">{l.merchant} · {l.neighborhood}</div>
                  <div className="text-[12.5px]">{price(l)}</div>
                </div>
                <button className="h-10 self-center rounded-full bg-ink px-4 text-[14px] font-medium text-white">Hold</button>
              </div>
            );
          })}
          {watch && (
            <div className="rounded-[12px] border border-line bg-white p-3">
              <div className="text-[12px] font-medium text-good">Watching</div>
              <p className="mt-1 text-[15px] leading-[1.6]">
                Tell me when <u className="decoration-line underline-offset-4">{what.join(" or ").toLowerCase()}</u> opens{" "}
                <u className="decoration-line underline-offset-4">{when.toLowerCase()}</u> <u className="decoration-line underline-offset-4">{where.toLowerCase()}</u>{" "}
                under <u className="decoration-line underline-offset-4">$40</u>.
              </p>
              <div className="mt-2"><Why text={`You turned on "Tell me when more open up" for this search. Tap any underlined word to change it.`} /></div>
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
