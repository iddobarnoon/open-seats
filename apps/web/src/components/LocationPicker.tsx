import { useEffect, useRef, useState } from "react";
import { Icon } from "./Shell.tsx";
import { AskBell } from "./Ask.tsx";

/* Where you're searching from (Kaya, Dec 13: "when i click this it should be able to set location stuff"). Saved
   places, current location, a neighborhood search, and how far you'll go. Places and areas are sample data. */

export type Place = { id: string; label: string; area: string; short: string; icon: string; coords?: readonly [number,number] };

function places(home: string): Place[] { return [
  { id: "home", label: "Near home", area: home, short: home, icon: "home" },
  { id: "now", label: "Near me now", area: "Current location", short: "you", icon: "pin" },
  { id: "work", label: "Near work", area: "Hudson Yards, Manhattan", short: "Hudson Yards", icon: "bag" },
] }
const RADII: [string, number][] = [["Walkable", 0.5], ["1 mi", 1], ["3 mi", 3], ["Anywhere", Infinity]];

const areaPlace = (a: string): Place => ({ id: `area:${a}`, label: `Near ${a.split(",")[0]}`, area: a, short: a.split(",")[0] ?? a, icon: "pin" });

export function LocationPicker({ areas, home, place, radius, onPlace, onRadius, onClose }: { areas: string[]; home: string; place: Place; radius: number; onPlace: (p: Place) => void; onRadius: (r: number) => void; onClose: () => void }) {
  const PLACES = places(home)
  const [error, setError] = useState("")
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const down = (e: MouseEvent) => { if (box.current && e.target instanceof Node && !box.current.contains(e.target) && !(e.target instanceof Element && e.target.closest("[aria-expanded]"))) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [onClose]);
  const hits = q.trim() ? areas.filter((a) => a.toLowerCase().includes(q.trim().toLowerCase())) : [];
  const pick = (p: Place) => {
    if (p.id !== "now") { onPlace(p); onClose(); return }
    setError("Getting your location…")
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (!box.current) return
      onPlace({...p, coords:[coords.latitude, coords.longitude]})
      onClose()
    }, () => setError("Location unavailable. Search a neighborhood instead."), {timeout:8000})
  }

  return (
    <div ref={box} className="absolute left-0 top-[calc(100%+8px)] z-30 w-[min(380px,90vw)] origin-top-left rounded-[24px] border border-[#e6e8ea] bg-white p-3 shadow-[0_18px_40px_rgba(0,10,20,0.14)] animate-[os-pop_.18s_ease-out]">
      <label className="flex h-11 items-center gap-2 rounded-full bg-[#f5f5f5] px-4 text-[#6b6b6b] focus-within:bg-[#f0f0f0]">
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="9" cy="9" r="5.5" /><path d="m13.5 13.5 3 3" /></svg>
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a neighborhood or address" className="min-w-0 flex-1 bg-transparent text-[14px] text-[#000a14] outline-none placeholder:text-[#8f9294]" />
      </label>

      {error && <p role="status" className="px-3 pt-3 text-sm text-ink-2">{error}</p>}
      {hits.length > 0 ? (
        <div className="mt-2 flex flex-col">
          {hits.map((a) => <Row key={a} icon="pin" title={a.split(",")[0] ?? a} sub={a.split(",")[1]?.trim() ?? ""} onClick={() => pick(areaPlace(a))} />)}
        </div>
      ) : q.trim() ? (
        <p className="px-3 py-4 text-[13px] text-[#6b6b6b]">No neighborhood matches “{q}”. Ask your concierge to find it.</p>
      ) : (
        <>
          <div className="mt-2 flex flex-col">
            {PLACES.map((p) => <Row key={p.id} icon={p.id === "now" ? "pin" : p.icon} title={p.id === "now" ? "Use my current location" : p.label.replace("Near ", "").replace(/^./, (c) => c.toUpperCase())} sub={p.area} on={place.id === p.id} accent={p.id === "now"} onClick={() => pick(p)} />)}
          </div>
          <p className="mt-2 px-3 text-[12px] font-medium uppercase tracking-[0.08em] text-[#989898]">Nearby</p>
          <div className="flex flex-col">
            {areas.slice(0,2).map((a) => <Row key={a} icon="clock" title={a.split(",")[0] ?? a} sub={a.split(",")[1]?.trim() ?? ""} on={place.area === a} onClick={() => pick(areaPlace(a))} />)}
          </div>
        </>
      )}

      <div className="mt-2 border-t border-[#eef0f1] px-1 pt-3">
        <p className="px-2 text-[12px] font-medium uppercase tracking-[0.08em] text-[#989898]">How far will you go?</p>
        <div className="mt-2 flex gap-1.5 px-1">
          {RADII.map(([label, r]) => (
            <button key={label} onClick={() => onRadius(r)} className={`h-8 flex-1 rounded-full text-[13px] font-medium transition-colors ${radius === r ? "bg-[#000a14] text-white" : "bg-[#f0f0f0] text-[#000a14] hover:bg-[#e6e6e6]"}`}>{label}</button>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between rounded-[16px] bg-[#f8f8f8] py-2 pl-3 pr-2">
          <span className="text-[13px] text-[#6b6b6b]">Somewhere specific in mind?</span>
          <AskBell size={30} tone="white" ctx={{ kind: "place", title: `Around ${place.short}`, place: place.area, glyph: "📍", bg: "#f0f7fe", prompts: ["Somewhere easy to get to after work", "Halfway between me and a friend", "Near the L train"] }} />
        </div>
      </div>
    </div>
  );
}

function Row({ icon, title, sub, on, accent, onClick }: { icon: string; title: string; sub: string; on?: boolean; accent?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-[52px] items-center gap-3 rounded-[14px] px-3 text-left transition-colors hover:bg-[#f8f8f8]">
      <span className={`grid size-8 shrink-0 place-items-center rounded-full ${accent ? "bg-[#f0f7fe] text-[#2f6aa3]" : "bg-[#f0f0f0] text-[#000a14]"}`}>
        {icon === "clock" ? <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.5 1.5" /></svg> : <Icon name={icon} size={15} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[14px] ${accent ? "text-[#2f6aa3]" : "text-[#000a14]"} font-medium`}>{title}</span>
        <span className="block truncate text-[12.5px] text-[#6b6b6b]">{sub}</span>
      </span>
      {on && <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 10.5 3 3 7-7" /></svg>}
    </button>
  );
}
