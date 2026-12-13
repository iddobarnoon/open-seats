import Link from "next/link";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-6 md:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="Bilt Open Seats home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/bilt-logo.png" alt="Bilt" className="block h-[14px] w-auto md:h-4" />
          <span className="hidden border-l border-line pl-3 text-sm leading-none text-ink-soft sm:inline">Open Seats™</span>
        </Link>
        <Link href="/onboarding" className="btn btn-blue">
          Get Started
        </Link>
      </div>
    </header>
  );
}
