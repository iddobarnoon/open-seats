import { useState } from "react";

/* Agent working state + source circles, shared by the merchant chat. Same look as /desktop/chat (Kaya, Dec 12: "an
   agent working state too" and "These can be circle logos instead of the name"). Monogram stand-ins until real logos. */

export type SrcStyle = Record<string, { mark: string; bg: string; fg: string }>;

export function SourceDots({ names, size = 22, styles = {} }: { names: string[]; size?: number; styles?: SrcStyle | undefined }) {
  return (
    <span className="flex items-center">
      {names.map((n, i) => {
        const st = styles[n] ?? { mark: n[0], bg: "#f0f0f0", fg: "#000a14" };
        return (
          <span key={n} title={n} aria-label={n} className="grid shrink-0 place-items-center rounded-full font-semibold ring-2 ring-white" style={{ width: size, height: size, marginLeft: i ? -4 : 0, background: st.bg, color: st.fg, fontSize: size * 0.45, zIndex: names.length - i }}>
            {st.mark === "you" ? <svg viewBox="0 0 20 20" width={size * 0.6} height={size * 0.6} fill="currentColor"><circle cx="10" cy="7" r="3.5" /><path d="M3.5 17a6.5 6.5 0 0 1 13 0Z" /></svg> : st.mark}
          </span>
        );
      })}
    </span>
  );
}

export function Working({ steps, at, sources, styles }: { steps: string[]; at: number; sources?: string[] | undefined; styles?: SrcStyle | undefined }) {
  const done = at >= steps.length;
  const [open, setOpen] = useState(false);
  if (done)
    return (
      <div className="flex flex-col gap-2">
        <button onClick={() => setOpen(!open)} className="flex items-center gap-1.5 self-start text-[13px] text-[#6b6b6b] hover:text-[#000a14]">
          Worked for {steps.length}s{sources ? <><span>·</span><SourceDots names={sources} size={20} styles={styles} /><span>{sources.length} sources</span></> : ""} <span className={`transition-transform ${open ? "rotate-90" : ""}`}>›</span>
        </button>
        {open && (
          <div className="flex flex-col gap-1.5 border-l-2 border-[#f0f0f0] pl-3 text-[13px] text-[#6b6b6b]">
            {steps.map((x) => <span key={x} className="flex items-center gap-2"><span className="text-good">✓</span>{x}</span>)}
            {sources && <span className="flex items-center gap-2 pt-1"><SourceDots names={sources} styles={styles} /><span className="text-[12px]">{sources.join(", ")}</span></span>}
          </div>
        )}
      </div>
    );
  return (
    <div className="flex flex-col gap-1.5 text-[14px]">
      {steps.slice(0, at + 1).map((x, i) =>
        i < at ? (
          <span key={x} className="flex items-center gap-2 text-[#6b6b6b]"><span className="text-good">✓</span>{x}</span>
        ) : (
          <span key={x} className="flex items-center gap-2"><span className="relative grid size-3.5 place-items-center"><span className="absolute size-3.5 animate-ping rounded-full bg-[#99d5ff]" /><span className="size-2 rounded-full bg-[#000a14]" /></span><span className="os-shimmer font-medium">{x}</span></span>
        ),
      )}
    </div>
  );
}
