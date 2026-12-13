/* Shared decoration for all three screens: the soft ground shadow and the soft sparkles. */

/** A soft blue shadow on the ground, so the house and cards sit on something without a hard shape. */
export function GroundShadow({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[50%] ${className}`}
      style={{ background: "radial-gradient(closest-side, rgba(95,182,245,0.34), rgba(153,213,255,0.16) 60%, rgba(153,213,255,0) 100%)" }}
    />
  );
}

export function Sparkle({ className = "", color = "#99d5ff" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M20 0 C22 14 26 18 40 20 C26 22 22 26 20 40 C18 26 14 22 0 20 C14 18 18 14 20 0Z" fill={color} />
    </svg>
  );
}
