"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The app's own dropdown, in place of the browser's native <select> menu (2026-12-13: "make every dropdown look like
 * our UI"). A white pill trigger; a white rounded menu with a soft shadow, optional group headings, a check on the
 * chosen row. Keyboard: arrows move, Enter or Space picks, Escape closes.
 */
export type SelectOption = { value: string; label: ReactNode; group?: string; sub?: ReactNode };

export function PillSelect({ value, options, onChange, label, size = "md", className = "", menuWidth, renderValue }: {
  value: string; options: SelectOption[]; onChange: (v: string) => void; label: string;
  size?: "sm" | "md"; className?: string; menuWidth?: number; renderValue?: (o: SelectOption | undefined) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  const place = useCallback(() => {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.max(r.width, menuWidth ?? 200);
    // Wider than its trigger: line up with whichever edge keeps it on screen, the right one near the right side.
    const left = r.left + width > window.innerWidth - 12 ? Math.max(12, r.right - width) : r.left;
    const below = window.innerHeight - r.bottom - 16, above = r.top - 16;
    const up = below < 220 && above > below;
    setPos({ left, width, ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }), maxHeight: Math.min(340, up ? above : below) });
  }, [menuWidth]);
  const show = () => { place(); setActive(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!list.current?.contains(e.target as Node) && !trigger.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", away);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("mousedown", away); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, place]);
  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const choose = (v: string) => { onChange(v); setOpen(false); trigger.current?.focus(); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { show(); return; }
      setActive((i) => Math.min(options.length - 1, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1))));
    }
    if ((e.key === "Enter" || e.key === " ") && open) { e.preventDefault(); const o = options[active]; if (o) choose(o.value); }
  };

  const h = size === "sm" ? "h-9 pl-3.5 pr-3" : "h-10 pl-4 pr-3.5";
  return (
    <span className={`relative inline-flex min-w-0 max-w-full ${className}`} onKeyDown={onKey}>
      <button ref={trigger} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? setOpen(false) : show())}
        className={`inline-flex w-full min-w-0 items-center justify-between gap-2 rounded-full border bg-surface text-[14px] font-medium text-ink outline-none transition-colors ${h} ${open ? "border-ink" : "border-hairline hover:border-[#b3b7bb]"}`}>
        <span className="min-w-0 truncate">{renderValue ? renderValue(current) : current?.label}</span>
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden
          className={`shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}><path d="M4 6l4 4 4-4" /></svg>
      </button>
      {open && pos && createPortal(
        <div ref={list} role="listbox" aria-label={label}
          className="os-pop fixed z-[90] overflow-y-auto rounded-[20px] border border-hairline bg-surface p-1.5 shadow-[0_12px_40px_rgba(0,10,20,0.14)]"
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}>
          {options.map((o, i) => {
            const head = o.group && o.group !== options[i - 1]?.group ? o.group : null;
            const on = o.value === value;
            return (
              <div key={o.value}>
                {head && <div className={`px-3 pb-1 t-label font-medium text-muted ${i ? "pt-3" : "pt-1.5"}`}>{head}</div>}
                <button type="button" role="option" aria-selected={on} data-i={i} onMouseEnter={() => setActive(i)} onClick={() => choose(o.value)}
                  className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2 text-left text-[14px] text-ink ${i === active ? "bg-[#f2f4f5]" : ""}`}>
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.sub != null && <span className="shrink-0 t-label tabular-nums text-muted">{o.sub}</span>}
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden
                    className={`shrink-0 ${on ? "text-ink" : "text-transparent"}`}><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>
                </button>
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </span>
  );
}
