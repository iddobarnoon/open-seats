import Link from "next/link";

/** Where the member app runs; set NEXT_PUBLIC_MEMBER_APP_URL to point somewhere else. */
const MEMBER_APP_URL = process.env.NEXT_PUBLIC_MEMBER_APP_URL ?? "http://localhost:5173";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-6 md:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="Bilt Open Seats home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bilt-logo.png" alt="Bilt" className="block h-4 w-auto md:h-[18px]" />
          <span className="hidden border-l border-line pl-3 text-[15px] leading-none text-ink-soft sm:inline">Open Seats™</span>
        </Link>
        <div className="flex items-center gap-2">
          {/* The member side of Open Seats (apps/web in this repo). Light grey on hover, no stroke. */}
          <a href={MEMBER_APP_URL} className="btn btn-nav btn-ghost hidden sm:inline-flex">
            Switch to Bilt member
          </a>
          <Link href="/onboarding" className="btn btn-nav btn-blue">
            Get Started
          </Link>
        </div>
      </div>
    </header>
  );
}
