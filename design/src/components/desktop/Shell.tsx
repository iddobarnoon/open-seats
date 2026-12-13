import Link from "next/link";

/* Desktop base, built from Kaya's Figma (Open Seats × Bilt, frames "Current Dashboard" 6:2 and "Current Chat" 9:2,
   Dec 12: "we're trying to optimize for the desktop experience right now"). Measurements and colors are taken from
   the frames. The Figma's icon SVGs and photos couldn't be downloaded from this session (figma.com is blocked), so
   icons are simple stand-ins and photos come from public/img until the real assets are exported into the project. */

/* Bilt core palette (Figma "Colors", 5:84): White #FFFFFF, Light Gray #F8F8F8, Standard Gray #F0F0F0, Sky #99D5FF,
   Black #000A14. Values are the swatches' fills; two swatch labels in the Figma still read older values (#CB63A4,
   #282427), so the fills win. */
export const C = {
  bg: "#ffffff", ink: "#000a14", ink2: "#6b6b6b", ink3: "#989898", btn: "#f0f0f0", pill: "#f0f0f0", line: "#e1e3e4", row: "#f8f8f8", bubble: "#000a14", sky: "#99d5ff",
};

/* Stand-in icons, 1.6px strokes, sized like the Figma's. Replace with the exported Figma SVGs. */
const PATHS: Record<string, string> = {
  pin: "M10 18s5.5-5.3 5.5-9.2a5.5 5.5 0 1 0-11 0C4.5 12.7 10 18 10 18Zm0-7.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  home: "M3.5 9 10 3.5 16.5 9v7.5h-4.5v-4.5h-4v4.5H3.5Z",
  plane: "M2.5 11.5 17.5 6l-1.5 3-5 1.5 1 6-2 1-2.5-5.5-3 1-1-1.5Z",
  rewards: "M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM3 8h14M3 12h14M8 3v14M12 3v14",
  wallet: "M3 6h14v9H3zM3 9h14",
  cal: "M4 5.5h12v11H4zM4 8.5h12M7.5 3.5v3M12.5 3.5v3",
  map: "M3 5.5 7.5 3.5l5 2 4.5-2v11l-4.5 2-5-2-4.5 2Z M7.5 3.5v11M12.5 5.5v11",
  left: "M12 4.5 6.5 10l5.5 5.5", right: "M8 4.5l5.5 5.5L8 15.5",
  bag: "M5 7h10l-1 10H6ZM7.5 7V5.5a2.5 2.5 0 0 1 5 0V7",
  bed: "M3 15V6M3 11h14v4M17 15v-4M6 11V9h4v2",
  gift: "M3.5 8h13v3h-13zM4.5 11h11v6h-11zM10 8v9M10 8S8.5 4 6.8 5s.7 3 3.2 3Zm0 0s1.5-4 3.2-3-.7 3-3.2 3Z",
  expand: "M4 9V4h5M16 11v5h-5", list: "M5 6h10M5 10h10M5 14h10",
  bell: "M10 7V5.2M8.3 5h3.4M4 14.5a6 6 0 0 1 12 0M2.5 14.5h15",
  plus: "M10 4v12M4 10h12", mic: "M10 2.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V5A2.5 2.5 0 0 1 10 2.5ZM5 9.5a5 5 0 0 0 10 0M10 14.5v3",
  compose: "M11 4H4v12h12V9M8 12l1-3 6-6 2 2-6 6Z", sidebar: "M3 3.5h14v13H3zM8 3.5v13M12.5 8 11 10l1.5 2",
  collapse: "M9 3v6H3M11 17v-6h6", up: "M7 9.5V5.5M7 5.5 5 7.5M7 5.5l2 2", pharmacy: "M5 6h10v10H5zM8 3h4v3H8zM10 8.5v5M7.5 11h5", dumbbell: "M3 10h14M5 7v6M15 7v6M3 8.5v3M17 8.5v3",
  thumbUp: "M6 9v7H3.5V9Zm0 0 3-6a1.8 1.8 0 0 1 2 2l-.5 3h4a1.5 1.5 0 0 1 1.5 1.8l-1 5A1.5 1.5 0 0 1 13.5 16H6",
  thumbDown: "M6 11V4H3.5v7Zm0 0 3 6a1.8 1.8 0 0 0 2-2l-.5-3h4a1.5 1.5 0 0 0 1.5-1.8l-1-5A1.5 1.5 0 0 0 13.5 4H6",
  spark: "M10 3v4M10 13v4M3 10h4M13 10h4M5.5 5.5l2.5 2.5M12 12l2.5 2.5M14.5 5.5 12 8M8 12l-2.5 2.5",
};
export function Icon({ name, size = 20, className = "" }: { name: keyof typeof PATHS | string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-[18px] font-normal tracking-[0.42em] text-[#000a14]" aria-label="Bilt">
      BILT
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg>
    </span>
  );
}

export function RoundBtn({ icon, label, size = 32, href, onClick }: { icon: string; label: string; size?: number; href?: string; onClick?: () => void }) {
  const cls = "grid shrink-0 place-items-center rounded-full bg-[#f0f0f0] text-[#000a14] transition-colors hover:bg-[#e6e6e6]";
  const s = { width: size, height: size };
  return href ? (
    <Link href={href} aria-label={label} className={cls} style={s}><Icon name={icon} size={size * 0.5} /></Link>
  ) : (
    <button aria-label={label} onClick={onClick} className={cls} style={s}><Icon name={icon} size={size * 0.5} /></button>
  );
}

export type Ctx = { title: string; place: string; img?: string; bg?: string; glyph?: string };

/* Way into Your concierge (Kaya, Dec 13: "it should just be like profile picture and a red dot"). The member's avatar;
   the dot means something in Activity is new or a watch needs them. */
export function ConciergeBtn({ size = 32, dot = true }: { size?: number; dot?: boolean }) {
  return (
    <Link href="/desktop/concierge" aria-label={dot ? "Your concierge, new activity" : "Your concierge"} className="relative grid shrink-0 place-items-center rounded-full bg-[#f0f0f0] font-semibold text-[#000a14] transition-colors hover:bg-[#e6e6e6]" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      EY{dot && <span className="absolute right-0 top-0 rounded-full bg-[#e0533d] ring-2 ring-white" style={{ width: size * 0.28, height: size * 0.28 }} />}
    </Link>
  );
}

/* Composer. With `context`, a node sits above the input, like Bilt's concierge does today when you tap a listing's bell
   (Kaya's screenshot, Dec 12): thumbnail, title, place, and an x to drop it. Questions then refer to that listing. */
export function Composer({ value, onChange, onSend, placeholder = "Ask anything...", width, context, onClearContext }: { value: string; onChange: (v: string) => void; onSend: () => void; placeholder?: string; width?: number | string; context?: Ctx | null; onClearContext?: () => void }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSend(); }} className="flex flex-col gap-2 rounded-[29px] border border-[#eceff1] bg-[#ffffff] p-[7px] pr-[18px] shadow-[0_7px_14px_rgba(0,0,0,0.17)] transition-colors focus-within:border-[#c4c8cc]" style={{ width }}>
      {context && (
        <div className="flex w-[320px] max-w-full items-center gap-3 rounded-[20px] border border-[#e1e3e4] p-2 pr-3">
          <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-[#f0f0f0] text-[26px]" style={context.img ? { background: `url(${context.img}) center/cover` } : context.bg ? { background: context.bg } : undefined}>{!context.img && context.glyph}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-medium text-[#000a14]">{context.title}</span>
            <span className="flex items-center gap-1 text-[12.5px] text-[#6b6b6b]"><Icon name="pin" size={12} />{context.place}</span>
          </span>
          <button type="button" aria-label="Remove context" onClick={onClearContext} className="text-[#6b6b6b]"><svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l8 8M11 3l-8 8" /></svg></button>
        </div>
      )}
      <div className="flex h-[43px] items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f0f0f0]"><Icon name="plus" size={20} /></span>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={context ? "Ask about this…" : placeholder} className="min-w-0 flex-1 bg-transparent text-[15px] text-[#000a14] outline-none placeholder:text-[#696b6d]" />
        {value ? (
          <button aria-label="Send" className="grid size-8 place-items-center rounded-full bg-[#000a14] text-white"><svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M7 11.5v-9M3 6.5l4-4 4 4" /></svg></button>
        ) : (
          <Icon name="mic" size={18} />
        )}
      </div>
    </form>
  );
}
