import Link from "next/link";
import { CATEGORY_TONE, discountOf, pointsFor, startLabel, untilStart, type Listing } from "@/lib/listings";

/* The Explore card, every field the handoff lists: category, discount (when there is one), local start, time until
   start, neighborhood, title, merchant, points estimate or Free, current vs regular price, remaining seats (only
   when the source gives a count), image or category artwork. */
/* small = a thumbnail: the tone alone, no category word (it would be cut off) */
/* Prototype photos (Kaya, Dec 13: "make sure there's no empty image states"). A listing without its own image borrows
   the closest photo the prototype already has: the six in /img plus two Unsplash photos (pottery wheel, knit textiles)
   loaded from Unsplash. Rough matches for now (tennis borrows the pilates photo); swap in real merchant photos later. */
const U = (id: string) => `https://images.unsplash.com/${id}?w=900&q=80&fm=jpg&fit=crop`;
const POTTERY = U("photo-1794208936282-b62c8e6082ba"), KNIT = U("photo-1603321582010-d342bd5a2e07");
const BY_ID: Record<string, string> = { "wheel-101": POTTERY, "tuft-rug": KNIT };
const BY_KIND: Record<string, string> = {
  Pottery: POTTERY, Tufting: KNIT, Craft: KNIT, "Candle making": KNIT, Flowers: KNIT, Art: "/img/supper.webp", Painting: KNIT,
  Cooking: "/img/ramen.webp", Coffee: "/img/ramen.webp", Fitness: "/img/pilates.webp", Dance: "/img/gig.webp", Music: "/img/gig.webp",
  "Live music": "/img/gig.webp", Comedy: "/img/gig.webp", Theater: "/img/gig.webp", Karaoke: "/img/gig.webp", Film: "/img/gig.webp",
  Wellness: "/img/sauna.webp", Spa: "/img/sauna.webp", Meditation: "/img/sauna.webp", Swimming: "/img/sauna.webp",
  Social: "/img/supper.webp", "Wine tasting": "/img/supper.webp", Cocktails: "/img/supper.webp", Trivia: "/img/supper.webp", Bowling: "/img/supper.webp",
  Talks: "/img/bookstore.webp", Museum: "/img/bookstore.webp", Photography: "/img/bookstore.webp", Other: "/img/supper.webp",
};
export const photoOf = (l: Listing) => l.image ?? BY_ID[l.id] ?? BY_KIND[l.label ?? ""] ?? BY_KIND[l.category] ?? "/img/supper.webp";

export function Art({ l, className = "" }: { l: Listing; className?: string; small?: boolean }) {
  return (
    <span className={`block h-full w-full ${className}`} style={{ background: CATEGORY_TONE[l.category] }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photoOf(l)} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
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
