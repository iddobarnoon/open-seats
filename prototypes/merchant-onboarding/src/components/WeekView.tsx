"use client";

import { motion } from "motion/react";
import MembersMap from "@/components/MembersMap";
import type { MerchantType, Neighborhood, WeekInput } from "@/lib/merchants";

type Props = {
  type: MerchantType;
  week: WeekInput;
  businessName: string;
  /** Share of open spots Bilt members typically fill */
  fillShare: number;
  hood: Neighborhood;
};

/**
 * A typical week, one row per session: booked spots, the open spots Bilt members
 * would fill, and what stays open. Explains Open Seats™ without a paragraph.
 */
export default function WeekView({ type, week, businessName, fillShare, hood }: Props) {
  const w = type.words;
  const rows = type.week.rows.map((r) => {
    const booked = Math.max(0, Math.min(week.spots, week.booked + r.offset));
    const open = week.spots - booked;
    const bilt = Math.min(open, Math.round(open * fillShare));
    return { ...r, booked, open, bilt };
  });

  return (
    <div className="rounded-[var(--radius-media)] border border-line bg-white p-6 shadow-[0_12px_32px_rgba(0,0,0,0.08)] md:p-7">
      <p className="text-[17px] font-medium">A typical week at {businessName}</p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
        <Legend className="bg-[#cfcfcf]">Booked</Legend>
        <Legend className="bg-blue">Filled by Bilt members</Legend>
        <Legend className="border border-[#cfcfcf] bg-white">Still open</Legend>
      </div>

      <ul className="mt-5 divide-y divide-line">
        {rows.map((r, row) => (
          <li key={`${r.day}-${r.time}-${r.name}`} className="flex items-center gap-4 py-3.5">
            <div className="w-[128px] shrink-0">
              <p className="text-[14px] font-medium">
                {r.day} · {r.time}
              </p>
              <p className="truncate text-xs text-label">{r.name}</p>
            </div>
            {/* One dot per spot; dots shrink to keep big rooms on one line */}
            <div
              className="grid flex-1 gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${week.spots}, minmax(0, 10px))` }}
              aria-label={`${r.booked} booked, ${r.bilt} filled by Bilt members, ${r.open - r.bilt} open`}>
              {Array.from({ length: week.spots }).map((_, i) => {
                const base = "aspect-square w-full rounded-full";
                if (i < r.booked) return <span key={`b${i}`} className={`${base} bg-[#cfcfcf]`} />;
                if (i >= r.booked + r.bilt) return <span key={`o${i}`} className={`${base} border border-[#cfcfcf] bg-white`} />;
                // Member dots pop in one after another, row by row
                return (
                  <motion.span
                    key={`m${i}`}
                    className={`${base} bg-blue`}
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.2 + row * 0.08 + (i - r.booked) * 0.05, type: "spring", stiffness: 500, damping: 24 }}
                  />
                );
              })}
            </div>
            <span className="w-14 shrink-0 text-right text-xs tabular-nums text-ink-soft">
              {r.bilt > 0 ? `+${r.bilt} ${r.bilt === 1 ? w.spot : w.spots}` : r.open === 0 ? "Full" : `${r.open} open`}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-between rounded-xl bg-surface-2 px-4 py-3 text-sm">
        <span>
          <span className="font-medium tabular-nums">{hood.membersWithinMile.toLocaleString()}</span> Bilt members live within a mile
        </span>
        <span className="text-xs text-label">simulated</span>
      </div>
      <MembersMap hood={hood} />
    </div>
  );
}

function Legend({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-full ${className}`} />
      {children}
    </span>
  );
}
