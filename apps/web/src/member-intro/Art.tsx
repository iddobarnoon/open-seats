/* Shared decoration: the soft ground shadow, the soft sparkles and the yellow points coin. */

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

/** A yellow points coin with a star, the one warm accent on the Rent Day screen. */
export function Coin({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="coin-face" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="1" stopColor="#f2bf4b" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="44" r="32" fill="#e0a73a" />
      <circle cx="40" cy="38" r="32" fill="url(#coin-face)" />
      <circle cx="40" cy="38" r="22" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="3" />
      <path d="M40 24 L44 34 L55 35 L47 42 L49 53 L40 47 L31 53 L33 42 L25 35 L36 34Z" fill="#ffffff" fillOpacity="0.9" />
    </svg>
  );
}

export function Sparkle({ className = "", color = "#99d5ff" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M20 0 C22 14 26 18 40 20 C26 22 22 26 20 40 C18 26 14 22 0 20 C14 18 18 14 20 0Z" fill={color} />
    </svg>
  );
}
