"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/* The bottom tab bar: Concierge first, since that's where Open Seats lives now; Explore; Watches (the seat agent's
   watches); My seats. */
const TABS = [
  { href: "/concierge", label: "Concierge", icon: "M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" },
  { href: "/", label: "Explore", icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5z" },
  { href: "/agent", label: "Watches", icon: "M12 4a6 6 0 0 0-6 6v4l-2 3h16l-2-3v-4a6 6 0 0 0-6-6Zm-2 15a2 2 0 0 0 4 0" },
  { href: "/orders", label: "My seats", icon: "M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" },
];

export default function TabBar() {
  const path = usePathname();
  return (
    <nav className="app-tabs" aria-label="Main">
      {TABS.map((t) => {
        const on = t.href === "/" ? path === "/" || path.startsWith("/listing") : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`flex flex-1 flex-col items-center gap-1 pt-2 text-[10.5px] font-medium ${on ? "text-ink" : "text-ink-3"}`}>
            <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
              <path d={t.icon} fill="none" stroke="currentColor" strokeWidth={on ? 2.3 : 1.6} strokeLinejoin="round" strokeLinecap="round" />
            </svg>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
