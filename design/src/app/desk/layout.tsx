import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

/* The desk: local only. 404 in a production build, noindex, and nothing in the product links here. */
export const metadata: Metadata = { title: "Desk · Open Seats", robots: { index: false, follow: false } };

export default function DeskLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="min-h-full bg-white">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-6 text-[14px]">
          <span className="font-semibold">Open Seats · Desk</span>
          <Link href="/desk" className="text-ink-2 hover:text-ink">Now and Review</Link>
          <Link href="/desk/logs" className="text-ink-2 hover:text-ink">Logs</Link>
          <a href="/" target="_blank" className="ml-auto text-ink-3 hover:text-ink">Open the app ↗</a>
        </div>
      </header>
      {children}
    </div>
  );
}
