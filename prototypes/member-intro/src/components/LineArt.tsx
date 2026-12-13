/*
 * Line-style illustration for the opening "Paying your rent" moment:
 * thin ink outlines, white fills, and Bilt blue (#99D5FF) as the one accent.
 */

const INK = "#0a0a0b";
const STROKE = 1.6;

type Pt = readonly [number, number];
const pts = (list: readonly Pt[]) => list.map(([x, y]) => `${x},${y}`).join(" ");

/**
 * The faces of an extruded polygon that face the viewer, given the extrusion offset.
 * Each returned quad is one visible side wall.
 */
function sideWalls(face: readonly Pt[], o: Pt): Pt[][] {
  let area = 0;
  face.forEach(([x1, y1], i) => {
    const [x2, y2] = face[(i + 1) % face.length] ?? face[0]!;
    area += x1 * y2 - x2 * y1;
  });
  const walls: Pt[][] = [];
  face.forEach((a, i) => {
    const b = face[(i + 1) % face.length] ?? face[0]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const n: Pt = area > 0 ? [dy, -dx] : [-dy, dx];
    if (n[0] * o[0] + n[1] * o[1] > 0) {
      walls.push([a, b, [b[0] + o[0], b[1] + o[1]], [a[0] + o[0], a[1] + o[1]]]);
    }
  });
  return walls;
}

const line = { stroke: INK, strokeWidth: STROKE, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/* House: a front face with its right wall and roof pushed back for depth. */
const HOUSE_FRONT: Pt[] = [[110, 250], [110, 160], [170, 112], [230, 160], [230, 250]];
const HOUSE_DEPTH: Pt = [18, -12];

/* Check mark: a chunky tick, extruded down and to the left like the reference. */
const CHECK_FRONT: Pt[] = [[188, 196], [210, 174], [238, 202], [300, 128], [324, 148], [238, 246]];
const CHECK_DEPTH: Pt = [-9, 10];

function Coin({ cx, cy, rx = 30, ry = 9, t = 8, rotate = 0, ...rest }: { cx: number; cy: number; rx?: number; ry?: number; t?: number; rotate?: number } & Record<string, unknown>) {
  return (
    <g {...rest}>
      <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <path
        d={`M${cx - rx} ${cy} v${t} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy + t} v${-t}`}
        fill="#ffffff"
        {...line}
      />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#ffffff" {...line} />
      </g>
    </g>
  );
}

export function RentPaidScene({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="40 70 330 240" className={className} aria-hidden="true" overflow="visible">
      {/* Coins and accents float around the house */}
      <Coin data-coin cx={205} cy={290} rx={34} ry={10} />
      <Coin data-coin cx={78} cy={212} rx={24} ry={8} t={7} rotate={-24} />
      <Coin data-coin cx={330} cy={208} rx={22} ry={7} t={6} rotate={18} />
      <circle data-accent cx={104} cy={100} r={5} fill="#ffffff" {...line} />
      <path
        data-accent
        d="M322 246 C323.5 255 326 257.5 335 259 C326 260.5 323.5 263 322 272 C320.5 263 318 260.5 309 259 C318 257.5 320.5 255 322 246Z"
        fill="#ffffff"
        {...line}
      />

      {/* House */}
      <g data-house>
        {sideWalls(HOUSE_FRONT, HOUSE_DEPTH).map((w, i) => (
          <polygon key={i} data-draw points={pts(w)} fill="#e6f4ff" {...line} />
        ))}
        <polygon data-draw points={pts(HOUSE_FRONT)} fill="#ffffff" {...line} />
        <rect data-draw x={158} y={208} width={24} height={42} rx={3} fill="#cdeaff" {...line} />
        <rect data-draw x={124} y={176} width={20} height={20} rx={2} fill="#ffffff" {...line} />
        <rect data-draw x={196} y={176} width={20} height={20} rx={2} fill="#ffffff" {...line} />
        <path data-draw d="M134 176 V196 M124 186 H144 M206 176 V196 M196 186 H216" fill="none" {...line} />
      </g>

      {/* Check mark, hidden until rent is paid */}
      <g transform="translate(262 178) scale(1.25) translate(-256 -190)">
      <g data-check-mark style={{ transformOrigin: "256px 190px" }}>
        {sideWalls(CHECK_FRONT, CHECK_DEPTH).map((w, i) => (
          <polygon key={i} points={pts(w)} fill="#5fb2ee" {...line} />
        ))}
        <polygon points={pts(CHECK_FRONT)} fill="#99d5ff" {...line} />
        <path d="M214 180 L238 204" stroke="#ffffff" strokeOpacity={0.7} strokeWidth={3} strokeLinecap="round" />
      </g>
      </g>
    </svg>
  );
}
