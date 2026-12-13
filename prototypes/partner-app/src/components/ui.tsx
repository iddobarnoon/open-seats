import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "lg";

/** Pill buttons, onboarding style: ink #000a14 or soft grey #f0f0f0. One height everywhere (40px), so every
 *  button, chip and Ask pill lines up (2026-12-13 review: "make the height of the buttons consistent"). */
export const CONTROL_H = "h-10";
export function buttonClass(variant: Variant = "primary", size: Size = "sm") {
  const base = `inline-flex ${CONTROL_H} items-center justify-center gap-1.5 rounded-full text-[14px] leading-4 font-medium whitespace-nowrap ` +
    "transition-[transform,background-color,color] duration-200 ease-out-expo active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100";
  const s = size === "lg" ? "px-5" : "px-4";
  const v = {
    primary: "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active",
    secondary: "bg-secondary text-on-secondary hover:bg-secondary-hover active:bg-secondary-active",
    ghost: "text-ink-body hover:bg-secondary",
  }[variant];
  return `${base} ${s} ${v}`;
}

export function Button({
  variant = "primary", size = "sm", className = "", ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

export function LinkButton({ href, children, variant = "primary", size = "sm", className = "" }:
  { href: string; children: ReactNode; variant?: Variant; size?: Size; className?: string }) {
  return <Link href={href} className={`${buttonClass(variant, size)} ${className}`}>{children}</Link>;
}

const arrowSvg = (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M2 7h10m0 0L7.5 2.5M12 7l-4.5 4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const arrowClass = (tone: "light" | "dark") =>
  `grid h-10 w-10 place-items-center rounded-full shadow-arrow transition-transform duration-300 ease-spring ${tone === "light" ? "bg-surface text-ink" : "bg-primary text-on-primary"}`;

/** Round arrow button that sits on photos and cards (bilt.com feature cards). */
export function ArrowLink({ href, label, tone = "light", className = "" }: { href: string; label: string; tone?: "light" | "dark"; className?: string }) {
  return <Link href={href} aria-label={label} className={`${arrowClass(tone)} hover:scale-110 ${className}`}>{arrowSvg}</Link>;
}

/** Same arrow, decorative, for use inside a link that is already clickable. */
export function ArrowMark({ tone = "light", className = "" }: { tone?: "light" | "dark"; className?: string }) {
  return <span aria-hidden className={`${arrowClass(tone)} group-hover:scale-110 ${className}`}>{arrowSvg}</span>;
}

const TILE: Record<string, string> = {
  pottery: "var(--tile-pottery)", fitness: "var(--tile-fitness)", printmaking: "var(--tile-printmaking)", tufting: "var(--tile-tufting)", cooking: "var(--tile-cooking)",
};

/** Photo-style tile for a class. There are no class photos, so a color from the
 *  extracted ramps stands in, with bilt.com's sheen and bottom scrim on top. */
export function ClassTile({ category, caption, meta, className = "", children, label = true }:
  { category: string; caption?: ReactNode; meta?: ReactNode; className?: string; children?: ReactNode; label?: boolean }) {
  return (
    <div className={`relative overflow-hidden text-white ${className}`} style={{ background: TILE[category] ?? "var(--tile-other)" }}>
      <div aria-hidden className="absolute inset-0 opacity-60 [background-image:linear-gradient(rgba(255,255,255,.07)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.07)_1px,transparent_1px)] [background-size:32px_32px]" />
      <div aria-hidden className="sheen absolute inset-0" />
      <div aria-hidden className="scrim absolute inset-0" />
      {label && <span className="absolute left-5 top-5 rounded-full bg-white/25 px-2.5 py-1 t-label capitalize backdrop-blur-sm">{category}</span>}
      {children}
      {(caption || meta) && (
        <div className="absolute inset-x-5 bottom-4 flex items-end justify-between gap-3 t-small font-[460]">
          <span>{caption}</span><span className="opacity-60">{meta}</span>
        </div>
      )}
    </div>
  );
}

/** Flat UI card: white, 1px divider, 28px radius, no shadow. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[var(--radius-card)] border border-hairline bg-surface ${className}`}>{children}</div>;
}

/** The concierge suggests this, and nobody has acted on it yet: sky dashed outline. The only place the spark appears. */
export function SuggestedTag({ label = "Suggested" }: { label?: string }) {
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-dashed border-sky bg-sky-soft px-2.5 t-label text-ink">
      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden className="text-blue"><path d="M12 2c.5 0 .9.3 1 .8l1.3 4.6a3 3 0 0 0 2.1 2.1l4.6 1.3a1 1 0 0 1 0 2l-4.6 1.3a3 3 0 0 0-2.1 2.1L13 20.8a1 1 0 0 1-2 0l-1.3-4.6a3 3 0 0 0-2.1-2.1L3 12.8a1 1 0 0 1 0-2l4.6-1.3a3 3 0 0 0 2.1-2.1L11 2.8c.1-.5.5-.8 1-.8Z" /></svg>
      {label}
    </span>
  );
}

/** Already decided and in the owner's plan: solid ink with a check. */
export function PlannedTag({ label = "In your plan" }: { label?: string }) {
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 t-label text-on-primary">
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><path d="M3.5 8.5 6.5 11.5 12.5 4.5" /></svg>
      {label}
    </span>
  );
}

/** Container look for a suggestion card or row. */
export const suggestedBox = "border border-dashed border-sky bg-sky-soft";

/** Visible marker wherever seeded or simulated data is shown. */
export function Simulated({ what = "Simulated data" }: { what?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-warning/50 bg-[#fff8ec] px-2 py-0.5 t-label text-warning">
      <span aria-hidden>◌</span>{what}
    </span>
  );
}

/** Marker for data or calls that are real (Bilt MCP read, Bilt Checkout staging). */
export function Live({ what }: { what: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f5ee] px-2 py-0.5 t-label text-positive">
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-positive" />{what}
    </span>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "dark" | "positive" | "sky" }) {
  const t = { neutral: "bg-secondary text-on-secondary", dark: "bg-primary text-on-primary", positive: "bg-[#e8f5ee] text-positive", sky: "bg-sky-tint text-ink" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 t-label ${t}`}>{children}</span>;
}

/** Wordmark: spaced caps like the Bilt logo, plus a small grid glyph. */
export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-ink">
      <span className="text-[17px] tracking-[0.32em]">OPEN SEATS</span>
      <span aria-hidden className="grid h-[15px] w-[15px] grid-cols-2 gap-[1.5px] border-[1.5px] border-ink p-[1px]">
        <span className="bg-ink" /><span /><span /><span className="bg-ink" />
      </span>
    </span>
  );
}

/** Announcement bar (#0C2235 / #A6D3FF), used once at the top of every screen. */
export function Announcement() {
  return (
    <div className="flex h-10 items-center justify-center gap-3 bg-announce px-4 t-small text-announce-ink">
      Bilt hackathon prototype · studios, classes and demand are simulated data
    </div>
  );
}

export function TopNav({ app, links, cta }: {
  app: "Member" | "Partner";
  links: { href: string; label: string; active?: boolean }[];
  cta?: { href: string; label: string };
}) {
  return (
    <header className="sticky top-0 z-20">
      <Announcement />
      <div className="bg-page/90 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center gap-4 px-5">
          <Link href="/" className="flex items-center gap-3">
            <Wordmark />
            <span className="rounded-full bg-surface px-2.5 py-1 t-label text-ink-body shadow-nav">{app}</span>
          </Link>
          <nav className="mx-auto flex items-center gap-1 rounded-full bg-surface p-1 shadow-nav">
            {links.map((l) => (
              <Link key={l.href} href={l.href}
                className={`rounded-full px-4 py-1.5 t-body ${l.active ? "bg-secondary text-ink" : "text-ink-body hover:bg-secondary"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
          {cta ? <LinkButton href={cta.href}>{cta.label}</LinkButton> : <span className="w-[120px]" />}
        </div>
      </div>
    </header>
  );
}

/** Centered section header: H2 + optional muted subhead, as on bilt.com. */
export function SectionHeader({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <h2 className="t-h1">{title}</h2>
      {sub && <p className="t-lead max-w-2xl">{sub}</p>}
      {children}
    </div>
  );
}

export function Phone({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="mx-auto w-[320px] rounded-[var(--radius-phone)] bg-primary p-3 shadow-float">
      <div className="flex h-[560px] flex-col overflow-hidden rounded-[44px] bg-surface">
        <div className="flex flex-col items-center gap-1 border-b border-hairline bg-page px-4 pb-2 pt-4">
          <div className="mb-2 h-1.5 w-20 rounded-full bg-primary/80" />
          <span className="grid h-9 w-9 place-items-center rounded-full bg-secondary t-label text-ink">OS</span>
          <span className="t-label text-ink-body">{title}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Stat card number: mono, as in "Bilt by the Numbers". */
export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="t-mono text-[32px] leading-none tracking-[-1px] text-ink">{value}</span>
      <span className="t-small text-muted">{label}</span>
      {sub && <span className="t-label text-muted">{sub}</span>}
    </div>
  );
}
