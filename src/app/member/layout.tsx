import Link from "next/link";
import { buttonClass } from "@/components/ui";

// Temporary switch: the member pages are off unless MEMBER_APP_ENABLED=1.
// Read at server start (and at build time for static pages), so restart
// `npm run dev` or rebuild after changing it. API routes are not affected.
const enabled = process.env.MEMBER_APP_ENABLED === "1";

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  if (enabled) return children;
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface px-6 text-center">
      <h1 className="t-h2">The member app is paused</h1>
      <p className="max-w-md t-body text-muted">Member pages are turned off for now. The studio dashboard is still available.</p>
      <Link href="/partner" className={buttonClass("primary", "lg")}>Open the studio dashboard</Link>
    </main>
  );
}
