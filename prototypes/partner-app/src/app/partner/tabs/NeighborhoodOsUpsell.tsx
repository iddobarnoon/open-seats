"use client";

import { useState } from "react";
import { Badge, Button, Simulated, Stat } from "@/components/ui";
import { card, CardTitle, ChannelChip, SectionTitle, useInsights } from "../kit";

type Teaser = {
  studioName: string; contacts: number | null; openSeatsGuests30: number; newToYou30: number;
  segments: { key: string; label: string; desc: string; count: number | null }[];
  automations: { name: string; channel: string }[];
};

const COPY = {
  crm: { title: "See who your guests are", sub: "Bilt partners get them as contacts, next to customers from their booking tool." },
  marketing: { title: "Bring guests back", sub: "Bilt partners reach them by text, email and the Bilt app." },
};

/** What an Open Seats partner sees on a Neighborhood OS tab: counts only, and the case for upgrading. */
export default function NeighborhoodOsUpsell({ studioId, focus }: { studioId: string; focus: "crm" | "marketing" }) {
  const d = useInsights<Teaser>(studioId, "nos-teaser");
  const [asked, setAsked] = useState(false);
  if (!d) return <p className="t-body text-muted">Loading…</p>;
  const copy = COPY[focus];
  const count = (n: number | null) => (n == null ? "under 10" : n.toLocaleString());

  return (
    <section className="flex flex-col gap-6">
      <SectionTitle eyebrow="Neighborhood OS" title={copy.title} sub={copy.sub} />

      <div className={`${card} flex flex-col gap-6 p-7`}>
        <div className="flex flex-wrap items-center gap-3">
          <Badge>Not included in Open Seats</Badge>
          <Simulated what="Simulated member counts" />
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <Stat label="Contacts you'd have in your CRM" value={count(d.contacts)} sub="Bilt members plus your booking tool" />
          <Stat label="Open Seats guests, last 30 days" value={d.openSeatsGuests30} />
          <Stat label="New to you" value={d.newToYou30} />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-hairline pt-6">
          {asked ? (
            <p className="t-body text-ink">Bilt will text you.</p>
          ) : (
            <Button size="lg" onClick={() => setAsked(true)}>Become a Bilt partner</Button>
          )}
        </div>
      </div>

      {focus === "crm" ? (
        <div className={`${card} p-7`}>
          <CardTitle>Segments you&apos;d see</CardTitle>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {d.segments.map((s) => (
              <div key={s.key} className="flex flex-col gap-1 rounded-[24px] bg-secondary p-5">
                <span className="t-small text-muted">{s.label}</span>
                <span className="t-mono text-[28px] leading-none text-ink">{count(s.count)}</span>
                <span className="t-label text-muted">{s.desc}</span>
                <span aria-hidden className="mt-3 flex flex-col gap-1.5">
                  <span className="h-2.5 w-3/4 rounded-full bg-[#dcdedf]" /><span className="h-2.5 w-1/2 rounded-full bg-[#dcdedf]" />
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 t-small text-muted">Names unlock for Bilt partners. Groups under 10 stay hidden.</p>
        </div>
      ) : (
        <div className={`${card} p-7`}>
          <CardTitle>Ready to turn on</CardTitle>
          <div className="flex flex-col">
            {d.automations.map((a) => (
              <div key={a.name} className="flex items-center justify-between gap-4 border-t border-hairline py-4 first:border-t-0">
                <span className="text-[16px] text-ink">{a.name}</span>
                <ChannelChip channel={a.channel} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
