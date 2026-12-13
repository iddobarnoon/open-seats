"use client";

import { motion } from "motion/react";
import type { Neighborhood } from "@/lib/merchants";

/** Map tiles: Esri World Light Gray Canvas, zoom 13 drawn at 62% so the 1-mile radius fits a short map. */
const ZOOM = 13;
const SCALE = 0.62;
const TILE = 256 * SCALE;
const HEIGHT = 150;
const HALF_WIDTH = 360; // covers the widest the card gets

/** Web Mercator: lat/lng to pixel position at ZOOM, already scaled */
function project(lat: number, lng: number) {
  const n = 256 * 2 ** ZOOM;
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * n * SCALE,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n * SCALE,
  };
}

/** Pixels per mile at this latitude and zoom */
function pxPerMile(lat: number) {
  const metersPerPx = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** ZOOM;
  return (1609.34 / metersPerPx) * SCALE;
}

/** Small seeded random so each neighborhood always draws the same dots */
function seeded(seedText: string) {
  let a = [...seedText].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0), 1779033703);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Where Bilt members live around the business: one dot stands for a few dozen members (simulated).
 * By default the dots fade in with Motion. With `ping`, dots start hidden and ripple rings are drawn
 * for the go-live sequence to animate with GSAP (it targets [data-dot] and [data-ping]).
 */
export default function MembersMap({ hood, ping = false, className = "mt-3" }: { hood: Neighborhood; ping?: boolean; className?: string }) {
  const c = project(hood.lat, hood.lng);
  const radius = pxPerMile(hood.lat);

  const tiles: { x: number; y: number }[] = [];
  for (let x = Math.floor((c.x - HALF_WIDTH) / TILE); x <= Math.floor((c.x + HALF_WIDTH) / TILE); x++) {
    for (let y = Math.floor((c.y - HEIGHT / 2) / TILE); y <= Math.floor((c.y + HEIGHT / 2) / TILE); y++) {
      tiles.push({ x, y });
    }
  }

  const rand = seeded(hood.name);
  const count = Math.max(14, Math.min(48, Math.round(hood.membersWithinMile / 50)));
  const dots = Array.from({ length: count }, () => {
    const r = radius * (0.18 + 0.78 * Math.sqrt(rand()));
    const a = rand() * Math.PI * 2;
    return { dx: Math.cos(a) * r, dy: Math.sin(a) * r };
  }).filter((d) => Math.abs(d.dy) < HEIGHT / 2 - 6);

  const at = (dx: number, dy: number) => ({ left: `calc(50% + ${dx}px)`, top: `calc(50% + ${dy}px)` });

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-line bg-[#f3f1ed] ${className}`}
      style={{ height: HEIGHT }}
      role="img"
      aria-label={`Map of ${hood.name} with ${hood.membersWithinMile.toLocaleString()} Bilt members within a mile`}
    >
      {tiles.map((t) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${t.x}-${t.y}`}
          src={`https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${ZOOM}/${t.y}/${t.x}`}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none select-none"
          style={{ ...at(t.x * TILE - c.x, t.y * TILE - c.y), width: TILE, height: TILE }}
        />
      ))}

      {/* One-mile radius */}
      <div
        className="absolute rounded-full border-[1.5px] border-[#5cb6f2] bg-[#99d5ff]/20"
        style={{ ...at(-radius, -radius), width: radius * 2, height: radius * 2 }}
      />

      {ping &&
        [0, 1, 2].map((i) => (
          <span
            key={`ping-${i}`}
            data-ping
            className="absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#3d9fe6] opacity-0"
            style={at(0, 0)}
          />
        ))}

      {dots.map((d, i) => {
        const dot = "absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[1.5px] border-white bg-[#3d9fe6] shadow-[0_1px_2px_rgba(0,0,0,0.25)]";
        // Closest members light up first when pinged
        const order = Math.hypot(d.dx, d.dy) / radius;
        return ping ? (
          <span key={i} data-dot data-order={order.toFixed(3)} className={`${dot} opacity-0`} style={at(d.dx, d.dy)} />
        ) : (
          <motion.span
            key={`${hood.name}-${i}`}
            className={dot}
            style={at(d.dx, d.dy)}
            initial={{ opacity: 0, scale: 0.3 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 + order * 0.5, type: "spring", stiffness: 420, damping: 22 }}
          />
        );
      })}

      {/* The business */}
      <span
        className="absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[3px] border-white bg-ink text-white shadow-[0_2px_8px_rgba(0,0,0,0.3)]"
        style={at(0, 0)}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 10h16l-1.5-5h-13zM5 10v9h14v-9M10 19v-5h4v5" />
        </svg>
      </span>

      <span className="absolute bottom-1.5 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-ink-soft">
        1 mile
      </span>
      <span className="absolute bottom-1 right-1.5 rounded bg-white/75 px-1 text-[9px] text-label">
        Esri, HERE, Garmin, © OpenStreetMap
      </span>
    </div>
  );
}
