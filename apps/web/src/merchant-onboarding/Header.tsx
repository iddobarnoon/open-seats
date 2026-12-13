import biltLogo from "../../../../prototypes/merchant-onboarding/public/bilt-logo.png"

export default function Header() {
  return (
    <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-6 md:px-10">
        <a href="/merchant-onboarding" className="flex items-center gap-3" aria-label="Bilt Open Seats home">
          <img src={biltLogo} alt="Bilt" className="block h-4 w-auto md:h-[18px]" />
          <span className="hidden border-l border-line pl-3 text-[15px] leading-none text-ink-soft sm:inline">Open Seats™</span>
        </a>
        <div className="flex items-center gap-2">
          {/* The member side of Open Seats (apps/web in this repo). Light grey on hover, no stroke. */}
          <a href="/" className="btn btn-nav btn-ghost hidden sm:inline-flex">
            Switch to Bilt member
          </a>
          <a href="/merchant-onboarding/setup" className="btn btn-nav btn-blue">
            Get Started
          </a>
        </div>
      </div>
    </header>
  );
}
