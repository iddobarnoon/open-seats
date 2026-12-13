"use client";

import { CATALOG, EVALS, SAFETY } from "@/lib/genui";
import { useState } from "react";
import { Icon, RoundBtn } from "@/components/desktop/Shell";
import { Art } from "@/components/SeatCard";
import { BLOCKS, CASES, GROUPS, type Case, type Group } from "@/lib/cases";
import { caseOf, ctxKind, route, whenOf, type Kind } from "@/lib/concierge";
import { LISTINGS } from "@/lib/listings";

/* Cases review (Kaya, Dec 13: "see all the different cases ... on one dashboard ... where I can review how things would
   work"; then "why is this not reflecting our UI system?"). Built like Receipts: filters on top, a list on the left, and on
   the right the real chat running that question, so every case is shown in the actual UI. Below it, how the answer should
   work. "Today" runs the chat's real routing on the example question. */

type Status = "works" | "partial" | "misrouted" | "missing";
const STATUS: Record<Status, { label: string; tone: string; say: string }> = {
  works: { label: "Works", tone: "bg-[#000a14] text-white", say: "The chat above gives the right answer." },
  partial: { label: "Partial", tone: "bg-[#99d5ff] text-[#000a14]", say: "The chat gets to the right place, but its answer doesn't speak to this exact question yet." },
  misrouted: { label: "Wrong answer", tone: "bg-[#fde8e4] text-[#9b2c1f]", say: "The chat above sends this to a different kind of answer." },
  missing: { label: "Not built", tone: "bg-[#f0f1f2] text-[#6b6b6b]", say: "Designed below, not in the chat yet. The preview shows what happens today." },
};
const ORDER: Status[] = ["works", "partial", "misrouted", "missing"];

const LANDS: Record<Kind, string> = {
  date: "date-night picks", fitness: "class picks", tonight: "tonight's picks", cash: "Bilt Cash picks", rentday: "Rent Day picks",
  newhere: "a starter set", points: "points picks with a meter", rule: "a watch setup", form: "a form with likely answers filled in", refine: "two quick questions",
  other: "a short reply with starter chips", about: "the event's description", similar: "two cheaper picks", watch: "a watch on this venue", hold: "the order card", find: "filtered picks", faq: "a straight answer",
};

const isEvent = (c: Case) => c.ask.startsWith("(");
const actual = (c: Case): Kind => { const f = caseOf(c.ask); if (f?.kind === "faq") return "faq"; return c.ctx ? ctxKind(c.ask) : route(c.ask); };
const caseId = (c: Case) => caseOf(c.ask)?.id ?? whenOf(c.ask)?.id;
const statusOf = (c: Case): Status => {
  if (!c.want) return "missing";
  if (actual(c) !== c.want) return "misrouted";
  if ((c.want === "find" || c.want === "faq") && (caseId(c) ?? "") !== (c.findId ?? c.id)) return "misrouted";
  return c.generic ? "partial" : "works";
};
const chatHref = (c: Case, embed: boolean) => `/desktop/chat?q=${encodeURIComponent(c.ask)}${c.ctx ? `&ctx=${c.ctx}` : ""}${c.setup ? `&setup=${c.setup}` : ""}${embed ? "&embed=1" : ""}`;
const chip = (on: boolean) => `h-9 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors ${on ? "border-[#e6e8eb] bg-[#e6e8eb]" : "border-[#e1e4e6] bg-white hover:border-[#b3b7bb]"}`;
const pill = (on: boolean) => `h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors ${on ? "bg-[#000a14] text-white" : "border border-[#e1e4e6] hover:border-[#b3b7bb]"}`;

/* The catalog engineering builds from (src/lib/genui.ts, handoff in GENUI.md). */
function Catalog() {
  return (
    <div className="mt-5">
      <p className="max-w-[720px] text-[13.5px] leading-[20px] text-[#6b6b6b]">The concierge never makes up UI. Every reply is a sentence or two plus up to three of these {Object.keys(CATALOG).length} blocks, filled with real listing data. Only the member&rsquo;s own taps change anything. Handoff: <code>GENUI.md</code>.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 max-lg:grid-cols-1">
        {(Object.keys(CATALOG) as (keyof typeof CATALOG)[]).map((k) => {
          const b = CATALOG[k];
          const used = EVALS.filter((e) => e.blocks.includes(k));
          return (
            <section key={k} className="rounded-[22px] border border-[#e1e3e4] p-5">
              <div className="flex items-baseline justify-between gap-3"><h3 className="text-[17px] font-semibold">{b.name}</h3><span className="text-[12.5px] text-[#6b6b6b]">{used.length} {used.length === 1 ? "case" : "cases"}</span></div>
              <p className="mt-1.5 text-[14px] leading-[21px]">{b.purpose}</p>
              <p className="mt-3 text-[12.5px] font-medium text-[#6b6b6b]">Used when</p>
              <p className="mt-0.5 text-[14px] leading-[21px]">{b.when}</p>
              <p className="mt-3 text-[12.5px] font-medium text-[#6b6b6b]">Actions</p>
              <ul className="mt-1 flex flex-col gap-1">{b.actions.map((a) => <li key={a.label} className="text-[14px] leading-[20px]"><b className="font-medium">{a.label}</b> <span className="text-[#4a4f55]">{a.does}</span>{a.safety && <span title={SAFETY[a.safety]} className="ml-1.5 rounded-full bg-[#fdecea] px-2 py-0.5 text-[11px] font-medium text-[#9b2c1f]">{a.safety}</span>}</li>)}</ul>
              <p className="mt-3 text-[12.5px] font-medium text-[#6b6b6b]">Never</p>
              <ul className="mt-1 flex flex-col gap-1">{b.never.map((n) => <li key={n} className="flex gap-2 text-[14px] leading-[20px]"><span className="text-[#9b2c1f]">×</span>{n}</li>)}</ul>
              <p className="mt-3 text-[12px] text-[#8f9294]">Data: {b.data} · Prototype: {b.prototype}</p>
              <div className="mt-3 flex flex-wrap gap-1">{used.slice(0, 4).map((c) => <span key={c.id} className="rounded-full bg-[#f2f3f4] px-2.5 py-1 text-[12px] text-[#3d4247]">{c.ask}</span>)}</div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function Cases() {
  const [status, setStatus] = useState<Status | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [sel, setSel] = useState<string>(CASES[0]?.id ?? "");
  const [view, setView] = useState<"cases" | "parts">("cases");
  const inGroup = CASES.filter((c) => !group || c.group === group);
  const shown = inGroup.filter((c) => !status || statusOf(c) === status);
  const current = shown.find((c) => c.id === sel) ?? shown[0];

  return (
    <div className="font-sf flex min-h-screen justify-center bg-white text-[#000a14]">
      <div className="w-full max-w-[1320px] px-8 pb-12 pt-7 max-sm:px-4">
        <div className="flex items-center gap-3"><RoundBtn icon="left" label="Back to the chat" href="/desktop/chat" size={40} /><h1 className="text-[22px] font-semibold">Concierge cases</h1></div>
        <p className="mt-2 max-w-[720px] text-[13.5px] leading-[20px] text-[#6b6b6b]">Every question or worry a member could bring, with the real chat answering it. Each answer is one of six kinds, and every answer ends with next steps.</p>

        <div className="mt-5 inline-flex rounded-full bg-[#f2f3f4] p-1">
          {([["cases", "Cases"], ["parts", "Components"]] as const).map(([k, t]) => <button key={k} onClick={() => setView(k)} className={`h-8 rounded-full px-4 text-[13.5px] font-medium ${view === k ? "bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-[#6b6b6b]"}`}>{t}</button>)}
        </div>
        {view === "parts" ? <Catalog /> : <>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <button onClick={() => setStatus(null)} className={pill(!status)}>All<span className="ml-1.5 opacity-60">{inGroup.length}</span></button>
          {ORDER.map((s) => <button key={s} onClick={() => setStatus(status === s ? null : s)} className={pill(status === s)}>{STATUS[s].label}<span className="ml-1.5 opacity-60">{inGroup.filter((c) => statusOf(c) === s).length}</span></button>)}
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(Object.keys(GROUPS) as Group[]).map((g) => <button key={g} onClick={() => setGroup(group === g ? null : g)} className={chip(group === g)}>{GROUPS[g]}</button>)}
        </div>

        <div className="mt-5 grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-6 max-lg:grid-cols-1">
          <div className="flex flex-col gap-4">
            {shown.length === 0 && <p className="rounded-[18px] bg-[#f8f8f8] p-5 text-[14px] text-[#6b6b6b]">Nothing here with these filters.</p>}
            {(Object.keys(GROUPS) as Group[]).filter((g) => shown.some((c) => c.group === g)).map((g) => (
              <section key={g}>
                <h3 className="mb-1 px-2.5 text-[13px] font-medium text-[#6b6b6b]">{GROUPS[g]}</h3>
                {shown.filter((c) => c.group === g).map((c) => <Row key={c.id} c={c} sel={current?.id === c.id} onSel={() => { setSel(c.id); if (window.innerWidth < 1024) setTimeout(() => document.getElementById("case-detail")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }} />)}
              </section>
            ))}
          </div>
          {current && <Detail key={current.id} c={current} />}
        </div>
        </>}
      </div>
    </div>
  );
}

function Row({ c, sel, onSel }: { c: Case; sel: boolean; onSel: () => void }) {
  const s = statusOf(c);
  const l = c.ctx ? LISTINGS.find((x) => x.id === c.ctx) : undefined;
  return (
    <button onClick={onSel} className={`flex w-full items-center gap-3.5 rounded-[18px] p-2.5 text-left transition-colors ${sel ? "bg-[#f0f7fe] ring-1 ring-[#99d5ff]" : "hover:bg-[#f8f8f8]"}`}>
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-[#f0f0f0]">{l ? <Art l={l} small /> : <Icon name="bell" size={20} />}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-medium">{isEvent(c) ? c.ask.slice(1, -1) : c.ask}</span>
        <span className="mt-0.5 block truncate text-[13px] text-[#6b6b6b]">{c.concern}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${STATUS[s].tone}`}>{STATUS[s].label}</span>
        <span className="text-[12.5px] text-[#6b6b6b]">{BLOCKS[c.block].name}</span>
      </span>
    </button>
  );
}

function Detail({ c }: { c: Case }) {
  const s = statusOf(c);
  const k = actual(c);
  return (
    <aside id="case-detail" className="os-slide scroll-mt-4 flex lg:sticky lg:top-6 lg:max-h-[calc(100vh-48px)] flex-col self-start overflow-y-auto rounded-[22px] border border-[#e1e3e4] bg-white p-2.5 no-scrollbar">
        <div className="h-[560px] shrink-0 overflow-hidden rounded-[14px] border border-[#eceff1] bg-white max-sm:h-[480px]">
          <iframe src={chatHref(c, true)} title={`The chat answering: ${c.ask}`} className="h-full w-full" />
        </div>

      <div className="flex flex-col gap-5 px-2.5 pb-3 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${STATUS[s].tone}`}>{STATUS[s].label}</span>
            <p className="mt-2 text-[14px] leading-[20px] text-[#4a5056]">{STATUS[s].say}{s !== "works" ? ` Today it shows ${LANDS[k]}.` : ""}</p>
          </div>
          {<a href={chatHref(c, false)} target="_blank" rel="noreferrer" className="flex h-9 shrink-0 items-center rounded-full border border-[#e1e4e6] px-3.5 text-[13.5px] font-medium hover:border-[#b3b7bb]">Open the chat ↗</a>}
        </div>

        <div className="rounded-[16px] bg-[#f8f8f8] p-4">
          <p className="text-[13px] text-[#6b6b6b]">Worried about</p>
          <p className="mt-0.5 text-[15px] font-medium">{c.concern}</p>
        </div>

        <div>
          <h4 className="text-[16px] font-semibold">How it should work</h4>
          <p className="mt-1 text-[13.5px] text-[#6b6b6b]"><b className="font-medium text-[#000a14]">{BLOCKS[c.block].name}.</b> {BLOCKS[c.block].what}</p>
          <ol className="mt-3 flex flex-col gap-2.5">
            {c.how.map((h, i) => <li key={i} className="flex gap-3 text-[14.5px] leading-[21px]"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#e6f4ff] text-[12px] font-semibold text-[#1f5a85]">{i + 1}</span>{h}</li>)}
          </ol>
        </div>

        {c.clear.length > 0 && (
          <div>
            <h4 className="text-[16px] font-semibold">Makes clear what you&rsquo;re buying</h4>
            <ul className="mt-2 flex flex-col gap-1.5">{c.clear.map((x) => <li key={x} className="flex items-center gap-2.5 text-[14.5px]"><span className="size-2 rounded-full bg-[#99d5ff]" />{x}</li>)}</ul>
          </div>
        )}

        <div>
          <h4 className="text-[16px] font-semibold">Then offers</h4>
          <div className="mt-2 flex flex-wrap gap-1.5">{c.next.map((x) => <span key={x} className={`${chip(false)} leading-9`}>{x}</span>)}</div>
        </div>
      </div>
    </aside>
  );
}
