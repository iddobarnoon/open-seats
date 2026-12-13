/*
 * Line-style pieces for the Rent Day screens: thin ink outlines, white fills,
 * soft rounded corners, and Bilt blue (#99D5FF) as the one accent.
 * The soft sparkles come from Art.tsx, shared with the Open Seats screen.
 */

import { Sparkle } from "@/components/Art";

const INK = "#0a0a0b";
const BLUE = "#99d5ff";
const BLUE_DEEP = "#5fb2ee";
const BLUE_TINT = "#e6f4ff";

type Pt = readonly [number, number];

const line = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** A closed path through the points with each corner rounded off by up to `r` (one radius, or one per corner). */
function rounded(points: readonly Pt[], r: number | readonly number[]): string {
  const n = points.length;
  const at = (i: number): Pt => points[((i % n) + n) % n] ?? points[0]!;
  const toward = (a: Pt, b: Pt, d: number): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.min(d, len / 2) / len;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const f = (p: Pt) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = at(i);
    const ri = typeof r === "number" ? r : (r[i] ?? 0);
    d += `${i === 0 ? "M" : "L"}${f(toward(p, at(i - 1), ri))} Q${f(p)} ${f(toward(p, at(i + 1), ri))} `;
  }
  return `${d}Z`;
}

/** The side walls of an extruded polygon that face the viewer, for an extrusion offset `o`. */
function sideWalls(face: readonly Pt[], o: Pt): Pt[][] {
  let area = 0;
  face.forEach(([x1, y1], i) => {
    const [x2, y2] = face[(i + 1) % face.length] ?? face[0]!;
    area += x1 * y2 - x2 * y1;
  });
  const walls: Pt[][] = [];
  face.forEach((a, i) => {
    const b = face[(i + 1) % face.length] ?? face[0]!;
    const n: Pt = area > 0 ? [b[1] - a[1], a[0] - b[0]] : [a[1] - b[1], b[0] - a[0]];
    if (n[0] * o[0] + n[1] * o[1] > 0) {
      walls.push([a, b, [b[0] + o[0], b[1] + o[1]], [a[0] + o[0], a[1] + o[1]]]);
    }
  });
  return walls;
}

/**
 * An extruded shape: rounded side walls first, then the rounded front face on top.
 * With `sharpJoins`, corners where a side wall meets the front face stay sharp so the two join cleanly.
 */
function Solid({ face, depth, r, fill, side, draw = false, sharpJoins = false }: { face: readonly Pt[]; depth: Pt; r: number; fill: string; side: string; draw?: boolean; sharpJoins?: boolean }) {
  const drawAttr = draw ? { "data-draw": true } : {};
  const walls = sideWalls(face, depth);
  const joined = new Set(walls.flatMap((w) => [w[0], w[1]]));
  const wallR = r * 0.6;
  const faceRadii = face.map((p) => (sharpJoins && joined.has(p) ? 0 : r));
  return (
    <>
      {walls.map((w, i) => (
        <path key={i} d={rounded(w, sharpJoins ? [0, 0, wallR, wallR] : wallR)} fill={side} {...line} {...drawAttr} />
      ))}
      <path d={rounded(face, faceRadii)} fill={fill} {...line} {...drawAttr} />
    </>
  );
}

/* ---------- House ---------- */

const HOUSE_FRONT: Pt[] = [[110, 250], [110, 160], [170, 112], [230, 160], [230, 250]];

function HouseShape() {
  return (
    <>
      <Solid face={HOUSE_FRONT} depth={[18, -12]} r={10} fill="#ffffff" side={BLUE_TINT} draw sharpJoins />
      <rect data-draw x={158} y={206} width={24} height={44} rx={9} fill="#cdeaff" {...line} />
      <rect data-draw x={123} y={175} width={22} height={22} rx={7} fill="#ffffff" {...line} />
      <rect data-draw x={195} y={175} width={22} height={22} rx={7} fill="#ffffff" {...line} />
      <path data-draw d="M134 175 V197 M123 186 H145 M206 175 V197 M195 186 H217" fill="none" {...line} />
    </>
  );
}

export function LineHouse({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="102 98 156 160" className={className} aria-hidden="true" overflow="visible">
      <HouseShape />
    </svg>
  );
}

/* ---------- Check ---------- */

const CHECK_FRONT: Pt[] = [[188, 196], [210, 174], [238, 202], [300, 128], [324, 148], [238, 246]];

function CheckShape() {
  return (
    <>
      <Solid face={CHECK_FRONT} depth={[-9, 10]} r={8} fill={BLUE} side={BLUE_DEEP} />
      <path d="M216 182 L237 203" stroke="#ffffff" strokeOpacity={0.75} strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

/* ---------- Key ---------- */

export function LineKey({ className = "" }: { className?: string }) {
  const blade: Pt[] = [[44, 24], [112, 24], [112, 36], [102, 36], [102, 46], [92, 46], [92, 36], [44, 36]];
  return (
    <svg viewBox="0 0 120 64" className={className} aria-hidden="true" overflow="visible">
      <path d={rounded(blade, 4)} fill={BLUE} {...line} />
      <circle cx={28} cy={30} r={20} fill={BLUE} {...line} />
      <circle cx={24} cy={30} r={7} fill="#ffffff" {...line} />
    </svg>
  );
}

/* ---------- Screen 1 scene ---------- */

export function RentPaidScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="40 70 330 214" className={className} aria-hidden="true" overflow="visible">
      {/* Soft shadow on the ground under the house */}
      <defs>
        <radialGradient id="ground">
          <stop offset="0" stopColor="#5fb6f5" stopOpacity="0.34" />
          <stop offset="0.6" stopColor="#99d5ff" stopOpacity="0.16" />
          <stop offset="1" stopColor="#99d5ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse data-platform cx={178} cy={252} rx={140} ry={26} fill="url(#ground)" />

      {/* Soft sparkles, as on the Open Seats screen */}
      <g data-accent>
        <svg x={78} y={104} width={26} height={26} viewBox="0 0 40 40"><Sparkle color="#99d5ff" /></svg>
      </g>
      <g data-accent>
        <svg x={318} y={118} width={20} height={20} viewBox="0 0 40 40"><Sparkle color="#c9b8ff" /></svg>
      </g>
      <g data-accent>
        <svg x={300} y={232} width={14} height={14} viewBox="0 0 40 40"><Sparkle color="#5fb6f5" /></svg>
      </g>

      <g data-house>
        <HouseShape />
      </g>

      {/* Check mark, hidden until rent is paid */}
      <g transform="translate(262 206) scale(0.72) translate(-256 -190)">
        <g data-check-mark style={{ transformOrigin: "256px 190px" }}>
          <CheckShape />
        </g>
      </g>
    </svg>
  );
}
