/**
 * A stat framed by two laurel branches, like a press/award badge.
 * The branch is drawn once (left side) and mirrored for the right.
 */

type Pt = [number, number];

// Cubic Bézier for the branch's stem, from the bottom tip up to the top tip.
const P0: Pt = [17, 62];
const P1: Pt = [3, 52];
const P2: Pt = [2, 20];
const P3: Pt = [13, 2];

function bez(t: number): Pt {
  const u = 1 - t;
  return [
    u * u * u * P0[0] + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t * t * t * P3[0],
    u * u * u * P0[1] + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t * t * t * P3[1],
  ];
}
function tangentDeg(t: number): number {
  const u = 1 - t;
  const dx = 3 * u * u * (P1[0] - P0[0]) + 6 * u * t * (P2[0] - P1[0]) + 3 * t * t * (P3[0] - P2[0]);
  const dy = 3 * u * u * (P1[1] - P0[1]) + 6 * u * t * (P2[1] - P1[1]) + 3 * t * t * (P3[1] - P2[1]);
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

// Leaf pairs along the stem: one angled outward, one inward, shrinking toward the tip.
const LEAVES = Array.from({ length: 7 }).flatMap((_, i) => {
  const t = 0.12 + i * 0.125;
  const [x, y] = bez(t);
  const a = tangentDeg(t);
  const s = 1 - i * 0.07;
  return [
    { x, y, rot: a - 38, s },
    { x, y, rot: a + 38, s: s * 0.85 },
  ];
});
const LEAF = "M0 0 C 2.5 -2.4, 6.5 -2.4, 9 0 C 6.5 2.4, 2.5 2.4, 0 0 Z";

function Branch({ flip }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 64"
      className="h-[46px] w-[17px] shrink-0 text-[#a3a3a3]"
      style={flip ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden
    >
      <path
        d={`M${P0[0]} ${P0[1]} C ${P1[0]} ${P1[1]}, ${P2[0]} ${P2[1]}, ${P3[0]} ${P3[1]}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {LEAVES.map((l, i) => (
        <path
          key={i}
          d={LEAF}
          fill="currentColor"
          transform={`translate(${l.x.toFixed(2)} ${l.y.toFixed(2)}) rotate(${l.rot.toFixed(1)}) scale(${l.s.toFixed(2)})`}
        />
      ))}
    </svg>
  );
}

export default function LaurelStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <Branch />
      <div className="text-center">
        <p className="text-[20px] font-normal leading-none tracking-tight tabular-nums">{value}</p>
        <p className="mt-1.5 whitespace-nowrap text-[9.5px] font-medium uppercase tracking-[0.1em] text-ink-soft">{label}</p>
      </div>
      <Branch flip />
    </div>
  );
}
