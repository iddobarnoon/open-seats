import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Button({
  variant = "primary", className = "", ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  const base = "inline-flex h-[34px] items-center justify-center gap-1.5 rounded-full px-4 t-small font-[460] transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap";
  const v = {
    primary: "bg-primary text-on-primary hover:bg-black",
    secondary: "bg-secondary text-ink hover:bg-[#e4e7ea]",
    ghost: "text-ink hover:bg-secondary",
  }[variant];
  return <button className={`${base} ${v} ${className}`} {...props} />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[var(--radius-card)] bg-surface shadow-card ${className}`}>{children}</div>;
}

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

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "dark" | "positive" }) {
  const t = { neutral: "bg-secondary text-ink", dark: "bg-primary text-on-primary", positive: "bg-[#e8f5ee] text-positive" }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 t-label ${t}`}>{children}</span>;
}

export function TopNav({ app, links }: { app: "Member" | "Partner"; links: { href: string; label: string; active?: boolean }[] }) {
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
        <Link href="/" className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-on-primary t-label">OS</span>
          <span className="t-h3">Open Seats</span>
          <span className="t-label text-muted">{app}</span>
        </Link>
        <nav className="flex gap-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href}
              className={`rounded-full px-3 py-1.5 t-small ${l.active ? "bg-primary text-on-primary" : "text-ink hover:bg-secondary"}`}>
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function Phone({ children, title }: { children: ReactNode; title: string }) {
  return (
    <div className="mx-auto w-[320px] rounded-[var(--radius-phone)] bg-primary p-3 shadow-float">
      <div className="flex h-[560px] flex-col overflow-hidden rounded-[44px] bg-surface">
        <div className="flex flex-col items-center gap-0.5 border-b border-hairline bg-secondary/60 px-4 pb-2 pt-4">
          <div className="mb-2 h-1.5 w-20 rounded-full bg-primary/80" />
          <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary t-label">OS</span>
          <span className="t-label">{title}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="t-label text-muted">{label}</span>
      <span className="t-mono text-[28px] leading-none tracking-[-0.9px]">{value}</span>
      {sub && <span className="t-label text-muted">{sub}</span>}
    </div>
  );
}
