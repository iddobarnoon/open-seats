/* Hand-drawn SVG pieces for the member intro, all in the Bilt blue family. */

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

export function House({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="hs-roof" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fd0ff" />
          <stop offset="1" stopColor="#3e8fe0" />
        </linearGradient>
        <linearGradient id="hs-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d6ecff" />
        </linearGradient>
        <linearGradient id="hs-door" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9a8ff" />
          <stop offset="1" stopColor="#6f8cf0" />
        </linearGradient>
      </defs>
      <rect x="26" y="52" width="68" height="54" rx="8" fill="url(#hs-wall)" />
      <path d="M14 58 L60 18 L106 58 Q109 62 104 64 L16 64 Q11 62 14 58Z" fill="url(#hs-roof)" />
      <path d="M30 50 L60 24" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="4" strokeLinecap="round" />
      <rect x="50" y="74" width="20" height="32" rx="6" fill="url(#hs-door)" />
      <rect x="34" y="72" width="12" height="12" rx="3" fill="#99d5ff" />
      <rect x="74" y="72" width="12" height="12" rx="3" fill="#99d5ff" />
    </svg>
  );
}

export function Key({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 60" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ky" x1="0" x2="1">
          <stop offset="0" stopColor="#b9a8ff" />
          <stop offset="1" stopColor="#5fb6f5" />
        </linearGradient>
      </defs>
      <circle cx="26" cy="30" r="20" fill="none" stroke="url(#ky)" strokeWidth="11" />
      <path d="M44 30 H110 M92 30 V44 M104 30 V40" stroke="url(#ky)" strokeWidth="10" strokeLinecap="round" />
    </svg>
  );
}

export function Coin({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="cn" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="1" stopColor="#f2bf4b" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="44" r="32" fill="#e0a73a" />
      <circle cx="40" cy="38" r="32" fill="url(#cn)" />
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

export function CheckBadge({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" className={className} aria-hidden="true">
      <circle cx="28" cy="28" r="26" fill="#3fc27c" />
      <path data-check d="M17 29 L25 37 L40 20" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
