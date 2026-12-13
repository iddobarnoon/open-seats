import biltLogo from "../../../../prototypes/merchant-onboarding/public/bilt-logo.png"

/** Phia-style footer: a huge light-grey Bilt watermark, and one Get Started button. */
export default function Footer() {
  return (
    <footer className="relative mt-auto overflow-hidden bg-white">
      <img
        src={biltLogo}
        alt=""
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-10 w-[140%] max-w-none -translate-x-1/2 select-none opacity-[0.05] md:top-16 md:w-[112%]"
        style={{
          maskImage: "linear-gradient(to bottom, black 35%, transparent 95%)",
          WebkitMaskImage: "linear-gradient(to bottom, black 35%, transparent 95%)",
        }}
      />
      <div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-6 pb-10 pt-40 sm:flex-row sm:items-end md:px-10 md:pt-72">
        <div>
          <img src={biltLogo} alt="Bilt" className="block h-4 w-auto opacity-35" />
          <p className="mt-4 text-sm text-label">© 2026 Bilt · Open Seats™ Prototype</p>
        </div>
        <a href="/merchant-onboarding/setup" className="btn btn-blue">
          Get Started
        </a>
      </div>
    </footer>
  );
}
