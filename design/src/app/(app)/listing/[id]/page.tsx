import Link from "next/link";
import { notFound } from "next/navigation";
import { Art } from "@/components/SeatCard";
import { LISTINGS, discountOf, listingBy } from "@/lib/listings";
import Hold from "./Hold";

/* every listing is known ahead (sample data), so the page is built per id; blocking is fine for a mockup */
export const instant = false;

export function generateStaticParams() {
  return LISTINGS.map((l) => ({ id: l.id }));
}

/* Listing and manual hold, on a phone: the photo edge to edge with a back button over it, the details, and the
   hold in a bar stuck to the bottom (Kaya, Dec 12: "this is a mobile app"). Fields from the handoff: title,
   description, merchant, category, neighborhood, image, discovery source, start, time remaining, address when
   there is one, seat count or "Seat count undisclosed", price. No payment form on this page. */
export default async function ListingPage({ params }: PageProps<"/listing/[id]">) {
  const { id } = await params;
  const l = listingBy(id);
  if (!l) notFound();
  const off = discountOf(l);
  return (
    <>
      <div className="relative h-[300px] shrink-0">
        <Art l={l} />
        <Link href="/" aria-label="Explore seats" className="absolute left-4 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 shadow-[0_2px_8px_rgba(0,0,0,0.12)] backdrop-blur">
          <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden="true">
            <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
        {off > 0 && <span className="absolute bottom-4 right-4 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold">{off}% off</span>}
      </div>
      <div className="flex flex-col gap-2 px-5 pt-5">
        <span className="text-[12.5px] text-ink-3">
          {l.category} · {l.neighborhood} · {l.source === "partner" ? "Partner release" : "String-scouted"}
        </span>
        <h1 className="text-[26px] font-semibold leading-[1.12] tracking-[-0.025em]">{l.title}</h1>
        <p className="text-[14.5px] text-ink-2">{l.merchant}</p>
        <p className="pt-2 text-[15px] leading-[1.55] text-ink-2">{l.description}</p>
      </div>
      <dl className="mx-5 mt-5 border-t border-line text-[14.5px]">
        <Row k="Where" v={l.address ?? l.neighborhood} />
        <Row k="Seats" v={l.seats !== undefined ? `${l.seats} left` : "Seat count undisclosed"} />
        <Row k="Found by" v={l.source === "partner" ? "Partner release from the studio" : "String-scouted; discount estimated"} />
        <Row k="Hold" v="10 minutes to check out" />
      </dl>
      <Hold l={l} />
    </>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-3.5">
      <dt className="shrink-0 text-ink-3">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}
