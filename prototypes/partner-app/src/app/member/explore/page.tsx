"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CategoryGlyph, IconCalendar, IconClose, IconSearch } from "@/components/icons";
import { CATEGORY, catLabel, groupByStudio, MapView, StudioRow, type Ctx, type ListingView } from "../shared";

const chip = (on: boolean) =>
  `inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[16px] transition-colors duration-200 ${on ? "bg-primary text-on-primary" : "bg-secondary text-ink hover:bg-secondary-hover"}`;

export default function Explore() {
  const [pool, setPool] = useState<ListingView[] | null>(null);
  const [home, setHome] = useState<Ctx["home"]>();
  const [cat, setCat] = useState<string | null>(null);
  const [today, setToday] = useState(false);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("cat");
    fetch("/api/member/listings").then((r) => r.json()).then((d) => { setCat(fromUrl); setPool(d.pool); setHome(d.home); });
  }, []);

  const shown = (pool ?? []).filter((l) => (!cat || l.category === cat) && (!today || l.when.startsWith("Today")));
  const groups = groupByStudio(shown);

  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,46%)_1fr]">
      <main className="flex flex-col px-8 pb-16 pt-4">
        <div className="sticky top-0 z-10 -mx-8 flex flex-col gap-4 bg-surface/95 px-8 pb-4 pt-4 backdrop-blur">
          <div className="flex items-center gap-4">
            <Link href="/member" aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface text-ink shadow-md"><IconClose size={20} /></Link>
            <div className="flex h-[76px] flex-1 flex-col items-center justify-center rounded-full border border-hairline">
              <p className="flex items-center gap-2 text-[18px] text-ink"><IconSearch size={18} />Open seats near {home?.label ?? "you"}</p>
              <p className="t-small text-muted">{cat ? catLabel(cat) : "All categories"}</p>
            </div>
            <button onClick={() => { setCat(null); setToday(false); }} className="h-10 shrink-0 rounded-full bg-secondary px-4 text-[16px] text-ink hover:bg-secondary-hover">Clear all</button>
          </div>
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
            <button className={chip(!cat)} onClick={() => setCat(null)}>All classes</button>
            <button className={chip(today)} onClick={() => setToday((t) => !t)}><IconCalendar size={17} />Today</button>
            {Object.keys(CATEGORY).map((c) => (
              <button key={c} className={chip(cat === c)} onClick={() => setCat(cat === c ? null : c)}>
                <CategoryGlyph category={c} size={16} />{catLabel(c)}
              </button>
            ))}
          </div>
        </div>

        {!pool ? <p className="py-8 t-body text-muted">Finding open seats…</p>
          : groups.length === 0 ? <p className="py-8 t-body text-muted">No open seats match. Try another category or clear the filters.</p>
          : groups.map((g, i) => <StudioRow key={g[0].listingId} items={g} index={i} />)}
        <p className="mt-6 t-legal">Studios, classes, locations and earn rates are simulated data. The map is a stylized sketch, not a real basemap.</p>
      </main>
      <div className="sticky top-0 hidden h-screen p-3 pl-0 lg:block">
        <div className="relative h-full overflow-hidden rounded-[24px]">
          <MapView listings={shown} home={home} />
        </div>
      </div>
    </div>
  );
}
