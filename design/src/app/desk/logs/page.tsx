"use client";

import { useEffect, useState } from "react";

/* Logs: looked back through, not worked from. Decisions (with Kaya's words), Changes a day at a time, Archive. */
type E = { id: string; date: string; area: string; title: string; quote?: string; where?: string; why?: string };
type D = { decisions: E[]; changes: E[]; archive: E[] };
/* date-only seeds ("2026-12-12") read as local noon, so they don't slip a day */
const short = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function Logs() {
  const [s, setS] = useState<D | null>(null);
  useEffect(() => {
    fetch("/api/desk").then((r) => r.json()).then(setS);
  }, []);
  if (!s) return <p className="p-6 text-ink-3">Loading…</p>;
  return (
    <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-10 px-6 py-8 lg:grid-cols-3">
      <Col title="Decisions">
        {[...s.decisions].reverse().map((d) => (
          <Row key={d.id} e={d}>
            {d.quote && <q className="text-ink-2">{d.quote}</q>}
            {d.where && <span className="text-ink-3"> · {d.where}</span>}
          </Row>
        ))}
      </Col>
      <Col title="Changes">
        {[...s.changes].reverse().map((c) => (
          <Row key={c.id} e={c} />
        ))}
      </Col>
      <Col title="Archive">
        {s.archive.length ? [...s.archive].reverse().map((a) => <Row key={a.id} e={a}>{a.why}</Row>) : <p className="text-[13.5px] text-ink-3">Nothing cut or parked yet.</p>}
      </Col>
    </div>
  );
}

function Col({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="pb-2 text-[13px] text-ink-3">{title}</h2>
      {children}
    </section>
  );
}
function Row({ e, children }: { e: E; children?: React.ReactNode }) {
  return (
    <article className="flex flex-col gap-1 border-t border-line py-3 text-[14px]">
      <span className="text-[12px] text-ink-3">
        {short(e.date)} · {e.area}
      </span>
      <span>{e.title}</span>
      {children && <span className="text-[13px]">{children}</span>}
    </article>
  );
}
