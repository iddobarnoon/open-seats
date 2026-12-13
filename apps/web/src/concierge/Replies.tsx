import { useState } from "react"
import { Icon } from "../components/Shell.tsx"

const FEEDBACK_WHY = ["Not my thing", "Too pricey", "Wrong time", "Too far"];
export function Feedback({ onDraft }: { onDraft(text: string): void }) {
  const [vote, setVote] = useState<"up" | "down" | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const btn = (v: "up" | "down", label: string) => (
    <button onClick={() => { setVote(vote === v ? null : v); setWhy(null); onDraft(v === "up" && vote !== "up" ? "Show me more like this." : ""); }} aria-label={label} aria-pressed={vote === v}
      className={`grid size-7 place-items-center rounded-full transition-colors ${vote === v ? (v === "up" ? "bg-[#e8f5ee] text-[#1f8a4c]" : "bg-[#fdecec] text-[#c2413a]") : "hover:bg-[#f0f0f0] hover:text-[#000a14]"}`}>
      <Icon name={v === "up" ? "thumbUp" : "thumbDown"} size={16} />
    </button>
  );
  return (
    <div className="flex flex-col gap-2 text-[#696b6d]">
      <div className="flex items-center gap-1">
        {btn("up", "Good suggestions")}{btn("down", "Not helpful")}
        <span className="ml-1.5 text-[11px]">{vote === "up" ? "More like this" : vote === "down" && why ? `${why}` : "Now"}</span>
      </div>
      {vote === "down" && !why && (
        <div className="os-rise flex flex-wrap items-center gap-2">
          <span className="text-[12.5px]">What was off?</span>
          {FEEDBACK_WHY.map((r) => (
            <button key={r} onClick={() => { setWhy(r); onDraft(`These picks are off for me: ${r.toLowerCase()}. What else is open?`) }} className="h-8 rounded-full border border-[#e1e4e6] bg-white px-3 text-[13px] font-medium text-[#000a14] hover:border-[#b3b7bb]">{r}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AskSummary({ text, quantity, onDraft, onQuantity }: { text: string; quantity: number; onDraft(text: string): void; onQuantity(value: number): void }) {
  const [open, setOpen] = useState<number | null>(null)
  const options = [["Near home", "Anywhere in NYC"], ["Date night", "Fitness", "Make something", "Anything"], ["1 seat", "2 seats", "4 seats"], ["Tonight", "Tomorrow", "This week"]]
  const [values, setValues] = useState(() => [
    /near (home|me)/i.test(text) ? "Near home" : "Location",
    /date night/i.test(text) ? "Date night" : /fitness|soulcycle/i.test(text) ? "Fitness" : "Activity",
    `${quantity} seat${quantity === 1 ? "" : "s"}`,
    text.match(/tonight|tomorrow|this week(end)?/i)?.[0] ?? "When"
  ])
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
        <span className="pr-1 text-[#6b6b6b]">Looking for</span>
        {values.map((v, i) => (
          <button key={i} onClick={() => setOpen(open === i ? null : i)} className={`h-8 rounded-full border px-3 font-medium transition-colors ${open === i ? "border-transparent bg-[#e6e8eb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`}>{v} <span className="opacity-50">▾</span></button>
        ))}
      </div>
      {open !== null && <div className="flex flex-wrap gap-2">{options[open]?.map((option) => (
        <button key={option} className="h-8 rounded-full bg-soft px-4 text-[13px]" onClick={() => {
          setValues(values.map((v, i) => open === i ? option : v))
          if (open === 2) onQuantity(Number.parseInt(option, 10))
          else onDraft(`Refine that search: ${option}.`)
          setOpen(null)
        }}>{option}</button>
      ))}</div>}
    </div>
  )
}
