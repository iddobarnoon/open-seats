"use client";

import { useEffect, useRef, useState } from "react";
import { Composer, Icon, RoundBtn } from "@/components/desktop/Shell";
import { Working, type SrcStyle } from "@/components/desktop/Agent";
import { DEMAND, PLEDGE_GOAL, SALES, WAITING, initials, osPrice, type Cls, type Guest } from "./data";

/* Merchant concierge (Kaya, Dec 12: "there should be a chat"). The studio asks in plain words and the answer carries
   the action: release seats, send a welcome perk, draft the class members are asking for. Same working state and
   source circles as the member chat. Tapping a class's bell attaches it as context, like the member side. Answers
   read live page state, so a release from the chat shows up in Tonight's classes and the other way round. */

export type Kind = "tonight" | "release" | "new" | "demand" | "recap" | "who" | "slow" | "other";
export type Turn = { you: string; kind: Kind; ctx?: string };

const STEPS: Record<Kind, string[]> = {
  tonight: ["Reading tonight's schedule", "Checking bookings and payments", "Comparing with your last 4 Thursdays"],
  release: ["Checking open seats", "Applying your rules: floor, window, max seats", "Drafting the release"],
  new: ["Finding guests booked tonight", "Merging their profiles across bookings and payments"],
  demand: ["Counting watches from members within a mile", "Grouping by class and time"],
  recap: ["Pulling last week's Open Seats sales", "Checking who came back at full price"],
  who: ["Finding guests booked in this class"],
  slow: ["Comparing this class with the last 4 weeks"],
  other: ["Reading your request"],
};
const SOURCES: Partial<Record<Kind, string[]>> = {
  tonight: ["Your bookings", "Payments", "Bilt Neighborhood"],
  release: ["Your bookings", "Your rules"],
  new: ["Your bookings", "Payments", "Guest profiles"],
  demand: ["Bilt Neighborhood", "Member watches"],
  recap: ["Payments", "Guest profiles"],
  who: ["Your bookings", "Guest profiles"],
  slow: ["Your bookings"],
};
const SRC: SrcStyle = {
  "Your bookings": { mark: "K", bg: "#f0f0f0", fg: "#000a14" },
  Payments: { mark: "$", bg: "#f0f0f0", fg: "#000a14" },
  "Your rules": { mark: "R", bg: "#f0f0f0", fg: "#000a14" },
  "Bilt Neighborhood": { mark: "B", bg: "#000a14", fg: "#ffffff" },
  "Member watches": { mark: "B", bg: "#000a14", fg: "#ffffff" },
  "Guest profiles": { mark: "you", bg: "#99d5ff", fg: "#000a14" },
};

export const STARTERS: [string, Kind][] = [
  ["How's tonight looking?", "tonight"],
  ["Who's new tonight?", "new"],
  ["What are members nearby looking for?", "demand"],
  ["How did last week go?", "recap"],
];
const CTX_SUGGEST: [string, Kind][] = [["Release seats for this", "release"], ["Who's booked?", "who"], ["Why is it slow?", "slow"]];

const route = (q: string): Kind => {
  const s = q.toLowerCase();
  if (/release|open up|list|sell/.test(s)) return "release";
  if (/new|first|welcome/.test(s)) return "new";
  if (/want|demand|looking for|watch|nearby/.test(s)) return "demand";
  if (/last week|recap|how did|sold|revenue/.test(s)) return "recap";
  if (/tonight|today|how.?s|empty|slow/.test(s)) return "tonight";
  return "other";
};

/* Chat state lives in the page so the panel and the full view share one thread. */
export function useMerchantChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [progress, setProgress] = useState<Record<number, number>>({});
  const [ctx, setCtx] = useState<string | null>(null);
  const count = useRef(0);
  const send = (text: string, kind?: Kind) => {
    const ti = count.current;
    count.current += 1;
    const k = kind ?? (ctx ? (/who|booked/.test(text.toLowerCase()) ? "who" : /slow|why/.test(text.toLowerCase()) ? "slow" : "release") : route(text));
    setTurns((t) => [...t, { you: text, kind: k, ctx: ctx ?? undefined }]);
    setProgress((p) => ({ ...p, [ti]: 0 }));
    for (let i = 1; i <= STEPS[k].length; i++) setTimeout(() => setProgress((p) => ({ ...p, [ti]: i })), i * 800);
  };
  const reset = () => { setTurns([]); setProgress({}); count.current = 0; };
  return { turns, progress, ctx, setCtx, send, reset };
}
export type ChatState = ReturnType<typeof useMerchantChat>;

export type Studio = {
  classes: Cls[]; floor: number; maxSeats: number; guests: Guest[]; perks: string[]; added: boolean; neighborsFirst: boolean; guard: boolean; pledge: number | null; startPledge: () => void;
  release: (id: string) => void; sendPerk: (n: string) => void; addClass: () => void; openGuest: (g: Guest) => void;
};

const Btn = ({ done, doneText, onClick, children, ghost }: { done?: boolean; doneText?: string; onClick?: () => void; children: React.ReactNode; ghost?: boolean }) => (
  <button onClick={onClick} disabled={done} className={`h-9 shrink-0 whitespace-nowrap rounded-full px-4 text-[13px] font-medium ${done ? "bg-[#f0f0f0] text-good" : ghost ? "bg-[#f0f0f0] text-[#000a14]" : "bg-[#000a14] text-white"}`}>{done ? doneText ?? "Done ✓" : children}</button>
);
const Box = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col rounded-[16px] border border-[#e1e3e4] p-1">{children}</div>;
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex items-center gap-3 border-t border-[#f0f0f0] px-3 py-2.5 first:border-t-0">{children}</div>;

function ReleaseCard({ c, s }: { c: Cls; s: Studio }) {
  const open = c.cap - c.booked;
  const n = Math.min(s.maxSeats, open);
  const p = osPrice(c, s.floor);
  return (
    <div className="flex flex-col gap-3 rounded-[16px] border border-[#e1e3e4] p-4">
      <div className="flex items-baseline justify-between gap-3"><p className="text-[15px] font-medium">{c.name} · {c.time}</p><span className="text-[12.5px] text-[#6b6b6b]">{c.booked}/{c.cap} booked</span></div>
      <div className="grid grid-cols-3 gap-2 text-[13px]">
        {[[`${n} seats`, `of ${open} open`], [`$${p}`, `you set $${s.floor} floor`], ["1 mile", "members near you"]].map(([v, l]) => (
          <div key={l} className="rounded-[12px] bg-[#f8f8f8] p-2.5"><p className="text-[15px] font-medium">{v}</p><p className="text-[12px] text-[#6b6b6b]">{l}</p></div>
        ))}
      </div>
      <p className="flex items-center gap-2 rounded-[12px] bg-[#f0f7fe] px-3 py-2 text-[13px] text-[#24435c]"><span className="size-2 shrink-0 rounded-full bg-[#2f6aa3]" />{c.release ? "Held for neighbors whose hold rules fit. Each gets one message to approve. Nobody pays until they say yes." : `${WAITING[c.id]?.n ?? 0} neighbors are waiting for this class. ${WAITING[c.id]?.atFloor ?? 0} of them accept $${p} or more.`}</p>
      <p className="text-[12.5px] text-[#6b6b6b]">{s.neighborsFirst ? "Nearby buildings get a 20 min head start. " : ""}{s.guard ? "Hidden from anyone who paid full price here in the last 60 days. " : ""}Direct price stays ${c.price}. Unsold seats come back to you.</p>
      <div className="flex gap-2"><Btn done={c.release} doneText="Released ✓" onClick={() => s.release(c.id)}>Release {n} seats</Btn>{!c.release && <Btn ghost>Not tonight</Btn>}</div>
    </div>
  );
}

const P = ({ children }: { children: React.ReactNode }) => <p className="text-[15px] leading-[22px]">{children}</p>;

function Answer({ t, s }: { t: Turn; s: Studio }) {
  const ctxC = t.ctx ? s.classes.find((c) => c.id === t.ctx) : undefined;
  /* Pin the class this answer is about when it first renders, so a release doesn't make the answer jump. */
  const [slowId] = useState(() => [...s.classes].sort((a, b) => a.booked / a.cap - b.booked / b.cap)[0].id);
  const slow = s.classes.find((c) => c.id === slowId) ?? s.classes[0];
  if (t.kind === "tonight")
    return (
      <>
        <P><b className="font-medium">{slow.name} is the one to watch.</b> It&rsquo;s at {slow.booked} of {slow.cap}, and Thursdays usually land around {slow.usual}. The other classes are filling on their own.</P>
        <Box>
          {s.classes.map((c) => (
            <Row key={c.id}>
              <span className="w-[64px] text-[13px] font-medium">{c.time}</span>
              <span className="min-w-0 flex-1 truncate text-[13.5px]">{c.name}</span>
              <span className="flex h-1.5 w-[72px] overflow-hidden rounded-full bg-[#f0f0f0]"><span className="bg-[#000a14]" style={{ width: `${(c.booked / c.cap) * 100}%` }} /></span>
              <span className="w-[44px] text-right text-[12.5px] text-[#6b6b6b]">{c.booked}/{c.cap}</span>
            </Row>
          ))}
        </Box>
        <ReleaseCard c={slow} s={s} />
      </>
    );
  if (t.kind === "release") {
    const c = ctxC ?? slow;
    return (<><P>Here&rsquo;s the release, using your rules. Nothing goes live until you tap it.</P><ReleaseCard c={c} s={s} /></>);
  }
  if (t.kind === "new" || t.kind === "who") {
    const list = t.kind === "who" && ctxC ? s.guests.filter((g) => g.cls === ctxC.id) : s.guests.filter((g) => g.cls && g.visits === 1);
    return (
      <>
        <P>{t.kind === "who" && ctxC ? <><b className="font-medium">{list.length} guests in {ctxC.name}.</b> Tap one to open their profile.</> : <><b className="font-medium">{list.length} first-timers tonight</b>, both from Open Seats. A welcome perk is a good way to bring them back.</>}</P>
        <Box>
          {list.map((g) => (
            <Row key={g.n}>
              <button onClick={() => s.openGuest(g)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#f0f0f0] text-[12px] font-medium">{initials(g.n)}</span>
                <span className="min-w-0"><span className="block text-[14px] font-medium">{g.n} <span className="text-[12px] font-normal text-[#6b6b6b]">· {g.visits === 1 ? "First visit" : `${g.visits} visits`}</span></span><span className="block truncate text-[12.5px] text-[#6b6b6b]">{g.note}</span></span>
              </button>
              {g.visits === 1 && <Btn done={s.perks.includes(g.n)} doneText="Perk sent ✓" onClick={() => s.sendPerk(g.n)}>Send perk</Btn>}
            </Row>
          ))}
        </Box>
        <p className="text-[12px] text-[#6b6b6b]">Profiles show only activity at Kiln &amp; Co.</p>
      </>
    );
  }
  if (t.kind === "demand")
    return (
      <>
        <P><b className="font-medium">Thursday evening pottery is the gap.</b> {DEMAND[0].n} members within a mile are watching for it, and you only run one wheel class that night.</P>
        <Box>{DEMAND.map((d) => <Row key={d.what}><span className="w-[40px] text-[17px] font-medium text-gold">{d.n}</span><span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{d.what}</span><span className="text-[12.5px] text-[#6b6b6b]">{d.note}</span></span></Row>)}</Box>
        <div className="flex items-center gap-2"><Btn done={s.pledge !== null} doneText={s.pledge !== null && s.pledge >= PLEDGE_GOAL ? `${PLEDGE_GOAL} committed. Class is on ✓` : `Asked · ${s.pledge ?? 0} of ${PLEDGE_GOAL} committed`} onClick={s.startPledge}>Open Thursday 7 PM if {PLEDGE_GOAL} commit</Btn></div>
        <p className="text-[12px] text-[#6b6b6b]">Watchers get one message: Kiln &amp; Co. opens this class if {PLEDGE_GOAL} neighbors commit. Nobody pays unless it opens, and each still approves before paying.</p>
        <p className="text-[12px] text-[#6b6b6b]">Totals only. You never see who is watching.</p>
      </>
    );
  if (t.kind === "recap")
    return (
      <>
        <P><b className="font-medium">9 seats sold through Open Seats last week, $421 you&rsquo;d have left on the table.</b> 41% of those guests have already booked again at full price.</P>
        <Box>{SALES.map((x) => <Row key={x.when}><span className="min-w-0 flex-1"><span className="block text-[13.5px] font-medium">{x.cls} <span className="font-normal text-[#6b6b6b]">· {x.when}</span></span><span className="text-[12.5px] text-[#6b6b6b]">{x.why}</span></span><span className="text-right text-[13px]">{x.seats ? `${x.seats} × $${x.price}` : "—"}</span></Row>)}</Box>
      </>
    );
  if (t.kind === "slow" && ctxC)
    return <P><b className="font-medium">{ctxC.name} is at {ctxC.booked} of {ctxC.cap}.</b> The last 4 Thursdays averaged {ctxC.usual}. Most of those bookings came in after 6 PM, so it may still fill. Releasing a few seats now gives members nearby time to plan.</P>;
  return <P>I can help with tonight&rsquo;s seats, your guests, and what members nearby want. Try one of these.</P>;
}

export function MerchantChat({ chat, s, wide, onExpand, onClose }: { chat: ChatState; s: Studio; wide?: boolean; onExpand: () => void; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [chat.turns, chat.progress]);
  const ctxC = chat.ctx ? s.classes.find((c) => c.id === chat.ctx) : null;
  const submit = (text: string, kind?: Kind) => { chat.send(text, kind); setDraft(""); };

  return (
    <div className={`flex h-full min-h-0 flex-col bg-white ${wide ? "" : "rounded-[28px] border border-[#e2e4e6]"}`}>
      <div className="flex items-center justify-between gap-2 p-4">
        <div className="flex gap-2">
          <RoundBtn icon={wide ? "collapse" : "expand"} label={wide ? "Back to panel" : "Expand chat"} onClick={onExpand} />
          <RoundBtn icon="compose" label="New chat" onClick={chat.reset} />
        </div>
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-gold"><Icon name="spark" size={13} />Concierge for Kiln &amp; Co.</span>
        <button aria-label="Close chat" onClick={onClose} className="grid size-8 place-items-center rounded-full bg-[#f0f0f0] text-[#000a14]"><svg viewBox="0 0 14 14" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l8 8M11 3l-8 8" /></svg></button>
      </div>

      <div className="no-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-4">
        {chat.turns.length === 0 ? (
          <div className="m-auto flex flex-col items-center text-center">
            <span className="text-[#6b6b6b]"><Icon name="bell" size={40} /></span>
            <p className="mt-2 text-[17px] font-medium">Hi, Kiln &amp; Co.</p>
            <p className="mt-1.5 max-w-[290px] text-[13px] leading-[18px] text-[#6b6b6b]">Ask about tonight&rsquo;s seats, your guests, or what members nearby want. I&rsquo;ll do the work, you tap to approve.</p>
            <div className="mt-6 flex flex-col items-center gap-2">
              {STARTERS.map(([q, k], i) => <button key={q} onClick={() => submit(q, k)} className={`h-[34px] rounded-full px-4 text-[13px] ${i === 0 ? "bg-[#99d5ff]" : "bg-[#f0f0f0]"}`}>{q}</button>)}
            </div>
          </div>
        ) : (
          <div className={`mx-auto flex w-full flex-col gap-5 ${wide ? "max-w-[760px] pt-4" : ""}`}>
            {chat.turns.map((t, ti) => {
              const at = chat.progress[ti] ?? STEPS[t.kind].length;
              const c = t.ctx ? s.classes.find((x) => x.id === t.ctx) : null;
              return (
                <div key={ti} className="flex flex-col gap-4">
                  <div className="flex flex-col items-end gap-2">
                    {c && <span className="rounded-full border border-[#e1e3e4] px-3 py-1 text-[12px] text-[#6b6b6b]">About: {c.name} · {c.time}</span>}
                    <div className="max-w-[85%] rounded-[16px] rounded-br-[6px] bg-[#000a14] px-4 py-2.5 text-[14.5px] leading-[20px] text-white">{t.you}</div>
                  </div>
                  <Working steps={STEPS[t.kind]} at={at} sources={SOURCES[t.kind]} styles={SRC} />
                  {at >= STEPS[t.kind].length && <div className="os-reveal flex flex-col gap-3"><Answer t={t} s={s} />
                    {t.kind === "other" && <div className="flex flex-wrap gap-2">{STARTERS.map(([q, k]) => <button key={q} onClick={() => submit(q, k)} className="h-[34px] rounded-full bg-[#f0f0f0] px-4 text-[13px]">{q}</button>)}</div>}
                  </div>}
                </div>
              );
            })}
            <div ref={end} />
          </div>
        )}
      </div>

      <div className={`flex flex-col gap-2 px-2 pb-2 ${wide ? "mx-auto w-full max-w-[776px]" : ""}`}>
        {ctxC && <div className="flex flex-wrap gap-2 px-1">{CTX_SUGGEST.map(([q, k]) => <button key={q} onClick={() => submit(q, k)} className="h-[32px] rounded-full bg-[#f0f0f0] px-3.5 text-[12.5px]">{q}</button>)}</div>}
        <Composer value={draft} onChange={setDraft} onSend={() => draft.trim() && submit(draft.trim())} placeholder="Ask your concierge…" context={ctxC ? { title: ctxC.name, place: `Tonight · ${ctxC.time} · ${ctxC.booked}/${ctxC.cap} booked` } : null} onClearContext={() => chat.setCtx(null)} />
      </div>
    </div>
  );
}
