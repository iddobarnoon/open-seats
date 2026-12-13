"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* The desk: Now (the task board), Review (screens framed, pins, rounds, push, approve) and Feedback (notes on
   how we work). Logs live on their own page. Everything reads and writes /api/desk. */

type Task = { id: string; date: string; area: string; title: string; status: string; priority: number; need?: string };
type Pin = { x: number; y: number; frame: "Desktop" | "Phone"; path?: string };
type Note = {
  id: string; date: string; area: string; title: string; kind: string; text: string; status: string;
  screen?: string; pin?: Pin; round?: number; priority: number; pushed?: string; reply?: string; applied?: string;
};
type Round = { n: number; src: string; ask: string; date: string };
type Screen = {
  id: string; date: string; area: string; title: string; src: string; kind: string; ask: string; from: string;
  status: string; rounds: Round[]; pushed?: string; fresh?: boolean; seen?: string;
};
type Data = { tasks: Task[]; feedback: Note[]; screens: Screen[] };

const COLS = ["Waiting on you", "In progress", "Next", "Done"];
const FRAMES = { Desktop: { w: 1440, h: 900 }, Phone: { w: 390, h: 844 } } as const;
/* date-only seeds ("2026-12-12") read as local noon, so they don't slip a day */
const short = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

async function api(method: string, body?: unknown) {
  const r = await fetch("/api/desk", { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

export default function Desk() {
  const [data, setData] = useState<Data | null>(null);
  const [tab, setTab] = useState<"now" | "review" | "feedback">("review");
  const load = useCallback(async () => setData(await api("GET")), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load
    load();
    const t = setInterval(load, 5000); // sessions write too; keep the page current
    return () => clearInterval(t);
  }, [load]);
  if (!data) return <p className="p-6 text-ink-3">Loading…</p>;

  return (
    <div className="mx-auto max-w-[1400px] px-6 pb-24">
      <nav className="flex gap-6 border-b border-line py-4 text-[15px]">
        {(
          [
            ["now", "Now"],
            ["review", "Review"],
            ["feedback", "Feedback"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={tab === k ? "text-ink" : "text-ink-3 hover:text-ink"}>
            {l}
            {k === "review" && data.screens.some((s) => s.fresh) && <Dot />}
          </button>
        ))}
      </nav>
      {tab === "now" && <Now tasks={data.tasks} />}
      {tab === "review" && <Review data={data} reload={load} />}
      {tab === "feedback" && <Feedback notes={data.feedback.filter((n) => !n.screen)} reload={load} />}
    </div>
  );
}

function Dot() {
  return <i className="ml-1.5 inline-block h-[7px] w-[7px] -translate-y-0.5 rounded-full bg-[#2f6bff] shadow-[0_0_0_3px_rgba(47,107,255,0.18)]" />;
}

/* ---------- Now ---------- */
function Now({ tasks }: { tasks: Task[] }) {
  return (
    <div className="grid grid-cols-1 gap-8 pt-6 md:grid-cols-4">
      {COLS.map((c) => (
        <section key={c}>
          <h2 className="pb-2 text-[13px] text-ink-3">{c === "Done" ? "Done lately" : c}</h2>
          {tasks
            .filter((t) => t.status === c)
            .sort((a, b) => b.priority - a.priority)
            .map((t) => (
              <article key={t.id} className="flex flex-col gap-1 border-t border-line py-3">
                <span className="text-[14.5px]">{t.title}</span>
                <span className="text-[12px] text-ink-3">
                  {t.area} · P{t.priority} · since {short(t.date)}
                </span>
                {t.need && c !== "Done" && <span className="text-[13px] text-ink-2">{t.need}</span>}
              </article>
            ))}
        </section>
      ))}
    </div>
  );
}

/* ---------- Review ---------- */
function Review({ data, reload }: { data: Data; reload: () => void }) {
  const open = data.screens.filter((s) => s.status !== "Approved");
  const done = data.screens.filter((s) => s.status === "Approved");
  const [id, setId] = useState(open[0]?.id ?? data.screens[0]?.id);
  const s = data.screens.find((x) => x.id === id);

  useEffect(() => {
    if (s?.fresh) api("PATCH", { collection: "screens", id: s.id, patch: { fresh: false, seen: new Date().toISOString() } }).then(reload);
  }, [s?.id, s?.fresh, reload]);

  return (
    <div className="grid grid-cols-1 gap-8 pt-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="flex flex-col">
        {[...open, ...done].map((x) => {
          const notes = data.feedback.filter((n) => n.screen === x.id && n.status !== "Applied").length;
          return (
            <button key={x.id} onClick={() => setId(x.id)} className={`flex flex-col items-start gap-0.5 border-t border-line py-3 text-left ${x.id === id ? "text-ink" : "text-ink-3"}`}>
              <span className="text-[14.5px]">
                {x.title}
                {x.fresh && <Dot />}
              </span>
              <span className="text-[12px] text-ink-3">
                {x.area} · round {x.rounds.length} · {x.status === "Approved" ? "Approved" : notes ? `${notes} open` : "no open notes"}
              </span>
            </button>
          );
        })}
      </aside>
      {s && <Stage key={s.id} s={s} notes={data.feedback.filter((n) => n.screen === s.id)} reload={reload} />}
    </div>
  );
}

function Stage({ s, notes, reload }: { s: Screen; notes: Note[]; reload: () => void }) {
  /* the app is a phone app (Dec 12): its screens open at Phone size; spec pages at Desktop */
  const [frame, setFrame] = useState<"Desktop" | "Phone">(s.src.startsWith("/spec") ? "Desktop" : "Phone");
  const [pinning, setPinning] = useState(false);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [earlier, setEarlier] = useState(false);
  const [path, setPath] = useState(s.src);
  const box = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const round = s.rounds.length;
  const F = FRAMES[frame];

  useEffect(() => {
    const fit = () => box.current && setScale(Math.min(1, box.current.clientWidth / F.w));
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [F.w]);

  const shown = notes.filter((n) => (earlier || (n.round ?? 1) === round) && n.pin && n.pin.frame === frame && (n.pin.path ?? s.src) === path);
  const listed = notes.filter((n) => earlier || (n.round ?? 1) === round);
  const inRound = notes.filter((n) => (n.round ?? 1) === round);
  const pushedNotes = inRound.filter((n) => n.pushed);
  const madeCount = pushedNotes.filter((n) => n.status === "Applied").length;

  const save = async () => {
    if (!text.trim()) return;
    await api("POST", {
      collection: "feedback",
      entry: {
        area: s.area, title: text.trim().slice(0, 60), kind: "Note", text: text.trim(), status: "Open", screen: s.id, round, priority: 5,
        pin: draft ? { x: draft.x, y: draft.y, frame, path } : undefined,
      },
    });
    setText("");
    setDraft(null);
    setPinning(false);
    reload();
  };

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{s.title}</h2>
        <span className="text-[13px] text-ink-3">
          {s.area} · put up by {s.from} · round {round} · {short(s.rounds[round - 1]?.date ?? s.date)}
        </span>
      </div>
      <p className="max-w-[80ch] text-[14.5px] text-ink-2">{s.ask}</p>

      <div className="flex flex-wrap items-center gap-5 border-y border-line py-2.5 text-[14px]">
        {(["Desktop", "Phone"] as const).map((f) => (
          <button key={f} onClick={() => setFrame(f)} className={frame === f ? "text-ink" : "text-ink-3"}>
            {f}
          </button>
        ))}
        <button onClick={() => { setPinning((p) => !p); setDraft(null); }} className={pinning ? "text-[#2f6bff]" : "text-ink-3 hover:text-ink"}>
          {pinning ? "Click the screen to pin a note" : "Pin a note +"}
        </button>
        {round > 1 && (
          <button onClick={() => setEarlier((e) => !e)} className="text-ink-3 hover:text-ink">
            {earlier ? "Hide earlier pins" : "Show earlier pins"}
          </button>
        )}
        <a href={path} target="_blank" className="text-ink-3 hover:text-ink">Open ↗</a>
        <span className="ml-auto flex gap-5">
          <button
            disabled={!inRound.some((n) => n.status === "Open")}
            onClick={() => api("PATCH", { collection: "screens", id: s.id, patch: { push: true } }).then(reload)}
            className="text-ink disabled:text-ink-3"
          >
            Push
          </button>
          {s.status !== "Approved" ? (
            <button onClick={() => api("PATCH", { collection: "screens", id: s.id, patch: { status: "Approved" } }).then(reload)} className="text-ink-3 hover:text-ink">
              Approve
            </button>
          ) : (
            <span className="text-good">Approved</span>
          )}
        </span>
      </div>

      {s.pushed && pushedNotes.length > 0 && (
        <div className="flex items-center gap-3 text-[13px] text-ink-2">
          <span className="h-1 w-40 overflow-hidden rounded bg-soft">
            <span className="block h-full bg-ink" style={{ width: `${(madeCount / pushedNotes.length) * 100}%` }} />
          </span>
          {madeCount} of {pushedNotes.length} made
        </div>
      )}

      {/* the frame */}
      <div ref={box} className="w-full">
        <div className="relative mx-auto overflow-hidden rounded-[10px] border border-line bg-white" style={{ width: F.w * scale, height: F.h * scale }}>
          {s.kind === "Page" ? (
            <iframe
              ref={frameRef}
              src={s.src}
              title={s.title}
              onLoad={() => {
                try {
                  setPath(frameRef.current?.contentWindow?.location.pathname ?? s.src);
                } catch {}
              }}
              style={{ width: F.w, height: F.h, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0 }}
            />
          ) : s.kind === "Video" ? (
            <video src={`/api/desk/file?p=${encodeURIComponent(s.src)}`} controls className="h-full w-full object-contain" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/desk/file?p=${encodeURIComponent(s.src)}`} alt="" className="h-full w-full object-contain" />
          )}
          {pinning && (
            <div
              className="absolute inset-0 cursor-crosshair"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setDraft({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
              }}
            />
          )}
          {shown.map((n) => (
            <PinMark key={n.id} n={n} label={listed.indexOf(n) + 1} />
          ))}
          {draft && <span className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2f6bff] ring-4 ring-[#2f6bff]/20" style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }} />}
        </div>
      </div>

      {/* add a note (pinned or not) */}
      <div className="flex items-start gap-3 border-t border-line pt-4">
        <span className="w-32 shrink-0 pt-2 text-[13px] text-ink-3">{draft ? "Pinned note" : "Note on this screen"}</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && save()}
          rows={2}
          placeholder={draft ? "What should change here?" : "A note on the whole screen. Pin a note + to point at a spot."}
          className="min-w-0 flex-1 resize-none border-b border-line py-2 text-[14.5px] outline-none placeholder:text-ink-3"
        />
        <button onClick={save} disabled={!text.trim()} className="pt-2 text-[14px] text-ink disabled:text-ink-3">
          Add +
        </button>
      </div>

      <NoteList notes={listed} />
    </section>
  );
}

function PinMark({ n, label }: { n: Note; label: number }) {
  const done = n.status === "Applied";
  return (
    <span
      title={n.text}
      className={`absolute flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-semibold ${done ? "bg-white text-ink-3 ring-1 ring-line" : n.status === "In progress" ? "bg-ink text-white" : "bg-[#2f6bff] text-white ring-4 ring-[#2f6bff]/20"}`}
      style={{ left: `${(n.pin?.x ?? 0) * 100}%`, top: `${(n.pin?.y ?? 0) * 100}%` }}
    >
      {label}
    </span>
  );
}

function NoteList({ notes }: { notes: Note[] }) {
  if (!notes.length) return <p className="text-[13.5px] text-ink-3">No notes yet.</p>;
  return (
    <ol className="flex flex-col">
      {notes.map((n, i) => (
        <li key={n.id} className="grid grid-cols-[32px_minmax(0,1fr)_110px] gap-3 border-t border-line py-3 text-[14px]">
          <span className="text-ink-3">{n.pin ? i + 1 : "–"}</span>
          <span className="flex flex-col gap-1">
            <span>{n.text}</span>
            {n.reply && <span className="text-[13px] text-ink-2">↳ {n.reply}</span>}
            <span className="text-[12px] text-ink-3">
              Kaya · {short(n.date)} · round {n.round ?? 1}
              {n.pin ? ` · ${n.pin.frame}` : ""}
            </span>
          </span>
          <span className={`text-right text-[13px] ${n.status === "Applied" ? "text-good" : n.status === "In progress" ? "text-ink" : "text-ink-3"}`}>{n.status}</span>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Feedback ---------- */
function Feedback({ notes, reload }: { notes: Note[]; reload: () => void }) {
  const [kind, setKind] = useState("Working together");
  const [text, setText] = useState("");
  const save = async () => {
    if (!text.trim()) return;
    await api("POST", { collection: "feedback", entry: { area: "Process", title: text.trim().slice(0, 60), kind, text: text.trim(), status: "Open", priority: 3 } });
    setText("");
    reload();
  };
  return (
    <div className="flex max-w-[900px] flex-col gap-4 pt-6">
      <div className="flex items-start gap-3 border-b border-line pb-4">
        <select value={kind} onChange={(e) => setKind(e.target.value)} className="w-40 shrink-0 bg-transparent py-2 text-[13px] text-ink-2">
          {["Working together", "Speed", "Polish", "Other"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && save()}
          rows={2}
          placeholder="How should we work together? Not tied to a screen."
          className="min-w-0 flex-1 resize-none py-2 text-[14.5px] outline-none placeholder:text-ink-3"
        />
        <button onClick={save} disabled={!text.trim()} className="pt-2 text-[14px] disabled:text-ink-3">
          Add +
        </button>
      </div>
      <NoteList notes={notes} />
    </div>
  );
}
