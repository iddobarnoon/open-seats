import Link from "next/link";
import { CATEGORY_TONE, discountOf, pointsFor, startLabel, untilStart, type Listing } from "@/lib/listings";

/* The Explore card, every field the handoff lists: category, discount (when there is one), local start, time until
   start, neighborhood, title, merchant, points estimate or Free, current vs regular price, remaining seats (only
   when the source gives a count), image or category artwork. */
/* small = a thumbnail: the tone alone, no category word (it would be cut off) */
export function Art({ l, className = "", small }: { l: Listing; className?: string; small?: boolean }) {
  return l.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={l.image} alt="" className={`h-full w-full object-cover ${className}`} />
  ) : (
    <span className={`flex h-full w-full items-end p-4 ${className}`} style={{ background: CATEGORY_TONE[l.category] }}>
      {!small && <span className="text-[28px] font-semibold tracking-[-0.03em] text-black/25">{l.category}</span>}
    </span>
  );
}

export default function SeatCard({ l, now }: { l: Listing; now: Date }) {
  const off = discountOf(l);
  return (
    <Link href={`/listing/${l.id}`} className="group flex flex-col gap-3">
      <span className="relative block aspect-[16/10] overflow-hidden rounded-[16px] bg-soft">
        <Art l={l} className="transition-transform duration-500 group-hover:scale-[1.03]" />
        {off > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold">{off}% off</span>
        )}
        {l.seats !== undefined && l.seats <= 3 && (
          <span className="absolute right-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[12px] font-medium text-white">
            {l.seats} left
          </span>
        )}
      </span>
      <span className="flex flex-col gap-1">
        <span className="text-[12.5px] text-ink-3">
          {startLabel(l, now)} · {untilStart(l)} · {l.neighborhood}
        </span>
        <span className="text-[16px] font-semibold leading-[1.25] tracking-[-0.015em]">{l.title}</span>
        <span className="text-[13.5px] text-ink-2">
          {l.merchant} · {l.category}
        </span>
        <span className="mt-1 flex items-baseline gap-2 text-[14px]">
          {l.price === 0 ? (
            <b className="font-semibold">Free</b>
          ) : (
            <>
              <b className="font-semibold">{pointsFor(l.price).toLocaleString()} pts</b>
              <span className="text-ink-2">${l.price}</span>
              {l.regular && <s className="text-ink-3">${l.regular}</s>}
            </>
          )}
          {l.seats !== undefined && l.seats > 3 && <span className="ml-auto text-[12.5px] text-ink-3">{l.seats} seats</span>}
        </span>
      </span>
    </Link>
  );
}
