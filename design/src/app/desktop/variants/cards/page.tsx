"use client";

import Link from "next/link";
import { L } from "@/components/directions/Kit";
import type { Listing } from "@/lib/listings";
import { CardA, CardB, CardC, CardD, CardE, CardF } from "./Cards";

/* Design exploration: what an experience card has to carry, and six ways to lay it out, each shown with the same
   three sample listings (a partner release with a seat count and no photo, a scouted show with a photo and no count,
   a free event). All data is sample data. */

const SAMPLE = [L("wheel-101"), L("late-set"), L("open-mic")];

const QUESTIONS: { q: string; a: string }[] = [
  { q: "Is it for me?", a: "Photo or category art, title, merchant. Recognised in under a second, or the member scrolls on." },
  { q: "When, and how far?", a: "Day + start time, neighborhood, distance from home. Last-minute means time is often the deciding fact." },
  { q: "What does it cost me?", a: "Cash price first, points equivalent second; Bilt Cash only when the member has a balance. Regular price only when it's real." },
  { q: "Will it be gone?", a: "Seats left, only when the source gives a count. Never a made-up \"almost gone\"." },
  { q: "Why is the concierge showing me this?", a: "One line grounded in the member's own activity, when the concierge picked it." },
];

type Verdict = "Must" | "Nice" | "Cut";
const FIELDS: { field: string; v: Verdict; why: string }[] = [
  { field: "Title", v: "Must", why: "The thing itself. Two lines max, never truncated to one word." },
  { field: "Day + start time", v: "Must", why: "Last-minute inventory: the time decides more than anything else." },
  { field: "Cash price (or Free)", v: "Must", why: "What the seat costs at checkout. Holding it is a separate step and shouldn't read as a charge." },
  { field: "Photo / category art", v: "Must", why: "Fastest 'is it for me' signal; category tone when there's no photo." },
  { field: "Merchant · neighborhood", v: "Must", why: "Trust and place in one line. Neighborhood beats a full address on a card." },
  { field: "Hold a seat (CTA)", v: "Must", why: "Exact label kept. Feed cards can drop it if the whole card opens the listing (see F)." },
  { field: "Concierge bell", v: "Must", why: "Every card can go to the chat as context. Small, round, same place on every variant." },
  { field: "Points equivalent", v: "Nice", why: "Bilt's reason to exist, but secondary to dollars: one small line, never the headline." },
  { field: "Bilt Cash", v: "Nice", why: "Only when the member has a balance that covers part of it. Not in the sample data, so not shown." },
  { field: "Distance", v: "Nice", why: "Useful tonight, noise for next week. Only when we know home; otherwise neighborhood is enough." },
  { field: "Seats left", v: "Nice", why: "Only when the source gives a count, and only when it's low (5 or fewer). Scouted listings usually can't." },
  { field: "Regular price (struck)", v: "Nice", why: "Only when the merchant's regular price is real. Replaces a % badge, doesn't sit beside one." },
  { field: "\"Why this\" line", v: "Nice", why: "Must on concierge picks (D), absent in browse rows. Must be grounded, never generic." },
  { field: "Countdown", v: "Nice", why: "Only for tonight rows (E). Beyond ~12h it adds nothing the day + time doesn't." },
  { field: "Save (heart)", v: "Nice", why: "Saves feed the concierge's reasons, but it competes with the bell. Keep one of them on small cards." },
  { field: "Merchant initials avatar", v: "Cut", why: "Initials carry no information the merchant name doesn't, and cover the photo." },
  { field: "Category tag on photo", v: "Cut", why: "The photo and the row heading already say it." },
  { field: "Discount % badge", v: "Cut", why: "Duplicates the struck regular price and reads like a coupon site." },
  { field: "\"Released 14 min ago\"", v: "Cut", why: "Urgency without a decision attached. Listing page if anywhere." },
  { field: "Description, address, capacity bar", v: "Cut", why: "Listing page. The card's job is to earn the tap." },
];

const TONE: Record<Verdict, string> = { Must: "bg-[#000a14] text-white", Nice: "bg-[#99d5ff] text-[#000a14]", Cut: "bg-[#f0f0f0] text-[#6b6b6b]" };

const VARIANTS: { key: string; name: string; why: string; layout: "row" | "stack"; render: (l: Listing, i: number) => React.ReactNode }[] = [
  { key: "A", name: "Current", why: "The feed card today, recreated. Complete, but the avatar and tag cover the photo and the price block takes a whole band. Bell added beside the CTA.", layout: "row", render: (l, i) => <CardA l={l} tag={i === 0 ? "Tonight" : undefined} /> },
  { key: "B", name: "Compact ticket row", why: "For scanning 20 seats at once (search results, \"everything tonight\"). Time gets its own stub; price and points right-aligned so the eye can run down a column.", layout: "stack", render: (l) => <CardB l={l} /> },
  { key: "C", name: "Image-led", why: "The photo does the selling; facts sit on a gradient. Strong for shows and spaces, weak for listings without a photo (see the first card).", layout: "row", render: (l) => <CardC l={l} /> },
  { key: "D", name: "Concierge pick", why: "Leads with why the concierge chose it. For concierge-curated rows and chat replies; the reason has to be real, not filler.", layout: "row", render: (l) => <CardD l={l} /> },
  { key: "E", name: "Time-first", why: "For \"Tonight\": big start time and a countdown decide it, everything else is supporting.", layout: "row", render: (l) => <CardE l={l} /> },
  { key: "F", name: "Minimal", why: "Title, time, price. For dense secondary rows or inside chat; the whole card opens the listing, where the rest lives.", layout: "row", render: (l) => <CardF l={l} /> },
];

export default function CardVariants() {
  return (
    <main className="min-h-screen bg-white text-[#000a14]">
      <div className="mx-auto max-w-[1180px] px-10 pb-24 pt-8">
        <Link href="/desktop" className="text-[14px] text-[#6b6b6b] hover:text-[#000a14]">&larr; Back to desktop</Link>
        <h1 className="mt-4 text-[32px] font-medium tracking-[-0.01em]">Experience cards</h1>
        <p className="mt-1 max-w-[680px] text-[15px] text-[#6b6b6b]">What a card needs to carry, and six ways to lay it out. Every variant uses the same three sample listings. Sample data only.</p>

        <section className="mt-10">
          <h2 className="text-[21px] font-medium">What a card has to answer</h2>
          <p className="mt-1 text-[14px] text-[#6b6b6b]">The member&rsquo;s decisions, in the order they make them.</p>
          <ol className="mt-4 grid grid-cols-5 gap-3">
            {QUESTIONS.map((x, i) => (
              <li key={x.q} className="rounded-[16px] bg-[#f8f8f8] p-4">
                <p className="text-[12px] text-[#6b6b6b]">{i + 1}</p>
                <p className="mt-1 text-[15px] font-medium">{x.q}</p>
                <p className="mt-1.5 text-[13px] leading-snug text-[#6b6b6b]">{x.a}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-10">
          <div className="flex items-baseline gap-3">
            <h2 className="text-[21px] font-medium">Fields: must, nice, cut</h2>
            <span className="rounded-full bg-[#99d5ff] px-2.5 py-0.5 text-[12px] font-medium">Proposal</span>
          </div>
          <div className="mt-4 overflow-hidden rounded-[16px] border border-[#e1e3e4]">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[#f8f8f8] text-[12px] uppercase tracking-wide text-[#6b6b6b]">
                <tr><th className="px-4 py-2.5 font-medium">Field</th><th className="px-4 py-2.5 font-medium">Call</th><th className="px-4 py-2.5 font-medium">Why</th></tr>
              </thead>
              <tbody>
                {FIELDS.map((f) => (
                  <tr key={f.field} className="border-t border-[#eceff1]">
                    <td className="w-[230px] px-4 py-2 font-medium">{f.field}</td>
                    <td className="w-[80px] px-4 py-2"><span className={`rounded-full px-2.5 py-0.5 text-[12px] font-medium ${TONE[f.v]}`}>{f.v}</span></td>
                    <td className="px-4 py-2 text-[#6b6b6b]">{f.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 rounded-[16px] bg-[#f0f7fe] p-4 text-[14px] leading-relaxed">
            <p className="font-medium">Proposal (not decided)</p>
            <p className="mt-1 text-[#000a14]/80">Keep A&rsquo;s structure for the browse feed but drop the initials avatar and the category tag, fold time and distance into one line, and put the bell beside &ldquo;Hold a seat&rdquo;. Use D wherever the concierge chose the seat, E for the Tonight row, and B for long result lists. Points stay one quiet line under the cash price; seats left appear only with a real, low count.</p>
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-[21px] font-medium">Variants</h2>
          <p className="mt-1 text-[14px] text-[#6b6b6b]">Same three listings in each: Kiln & Co. (partner, 3 seats left, no photo), Third Rail (scouted, no seat count), The Basement (free). The bell on every card would send it to the concierge chat; it isn&rsquo;t wired up.</p>
          {VARIANTS.map((v) => (
            <div key={v.key} className="mt-8 grid grid-cols-[220px_1fr] gap-8 border-t border-[#eceff1] pt-6">
              <div>
                <p className="text-[13px] text-[#6b6b6b]">Variant {v.key}</p>
                <h3 className="text-[18px] font-medium">{v.name}</h3>
                <p className="mt-1.5 text-[13.5px] leading-snug text-[#6b6b6b]">{v.why}</p>
              </div>
              <div className={v.layout === "stack" ? "flex max-w-[640px] flex-col gap-2" : "flex flex-wrap items-start gap-4"}>
                {SAMPLE.map((l, i) => <div key={l.id} className={v.layout === "stack" ? "w-full" : undefined}>{v.render(l, i)}</div>)}
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
