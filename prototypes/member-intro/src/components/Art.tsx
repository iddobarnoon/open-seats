/* Shared decoration for all three screens: the glowing platform and the soft sparkles. */

export function Platform({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 260 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="pf-side" x1="0" x2="1">
          <stop offset="0" stopColor="#5fb6f5" />
          <stop offset="0.55" stopColor="#99d5ff" />
          <stop offset="1" stopColor="#b9a8ff" />
        </linearGradient>
        <linearGradient id="pf-top" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dcefff" />
        </linearGradient>
        <radialGradient id="pf-core">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="130" cy="70" rx="122" ry="44" fill="url(#pf-side)" />
      <ellipse cx="130" cy="58" rx="122" ry="44" fill="url(#pf-top)" />
      <ellipse cx="130" cy="58" rx="94" ry="32" fill="none" stroke="#99d5ff" strokeWidth="7" strokeDasharray="120 10" />
      <ellipse cx="130" cy="58" rx="62" ry="20" fill="none" stroke="#c9b8ff" strokeOpacity="0.7" strokeWidth="4" />
      <ellipse cx="130" cy="58" rx="54" ry="18" fill="url(#pf-core)" />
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
