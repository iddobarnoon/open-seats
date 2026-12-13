"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon, RoundBtn, Wordmark } from "@/components/desktop/Shell";
import { L, price } from "@/components/directions/Kit";
import { Art } from "@/components/SeatCard";
import { LaunchIntro } from "@/components/LaunchIntro";

/* Archived comparison, kept at /desktop/onboarding/experiments (Kaya, Dec 12 picked B delivered C-style, one screen per
   question; the live flow is /desktop/onboarding). M7 · Taste onboarding, three experiments (Kaya, Dec 12: "I kind of want to keep M7, and can we experiment what that
   might look like?" and earlier: "a unique onboarding experience for concierge revolving around experience ... this or
   that swiping ... zero-party data"). A: this-or-that pairs, B: tap what you'd say yes to, C: the concierge asks in
   chat. All three end on the same result: a first watch the member can edit, how loud alerts should be, and three
   picks. What they told us is shown back to them, saved to their profile, and deletable. Sample data only. */

type Taste = { likes: string[]; when: string; budget: string; seats: string; loud: string };
const START: Taste = { likes: [], when: "after work", budget: "under $50", seats: "1 seat", loud: "Only when it's worth it" };

const PAIRS: { q: string; a: [string, string]; img: [string, string]; set: (t: Taste, i: number) => Taste }[] = [
  { q: "A free evening. You'd rather…", a: ["Sweat it out", "Wind down"], img: ["url(/img/pilates.webp) center/cover", "url(/img/sauna.webp) center/cover"], set: (t, i) => ({ ...t, likes: [...t.likes, i ? "sauna or sound baths" : "pilates or climbing"] }) },
  { q: "Make or watch?", a: ["Make something", "Watch something"], img: ["linear-gradient(135deg,#d9c3a5,#8a6a48)", "url(/img/gig.webp) center/cover"], set: (t, i) => ({ ...t, likes: [...t.likes, i ? "comedy or live music" : "pottery or tufting"] }) },
  { q: "Food night?", a: ["Learn to cook it", "Someone else cooks"], img: ["url(/img/ramen.webp) center/cover", "url(/img/supper.webp) center/cover"], set: (t, i) => ({ ...t, likes: [...t.likes, i ? "supper clubs" : "cooking classes"] }) },
  { q: "When are you free?", a: ["Right after work", "Late night"], img: ["linear-gradient(135deg,#f3d9a6,#d08a4a)", "linear-gradient(135deg,#3a4a6b,#0d1526)"], set: (t, i) => ({ ...t, when: i ? "after 8 PM" : "6 to 8 PM" }) },
  { q: "Usually…", a: ["Just me", "Bringing someone"], img: ["linear-gradient(135deg,#e6e9ec,#b9c0c7)", "linear-gradient(135deg,#f0d3d0,#c9938c)"], set: (t, i) => ({ ...t, seats: i ? "2 seats" : "1 seat" }) },
  { q: "And for alerts…", a: ["Plan ahead", "Surprise me"], img: ["linear-gradient(135deg,#dfe8f2,#9fb6cf)", "linear-gradient(135deg,#99d5ff,#3c8fd0)"], set: (t, i) => ({ ...t, loud: i ? "Only when it's worth it" : "A weekly roundup" }) },
];

const TILES = [["Pottery", "linear-gradient(135deg,#d9c3a5,#8a6a48)"], ["Tufting", "linear-gradient(135deg,#e7c6d7,#a46a8a)"], ["Pilates", "url(/img/pilates.webp) center/cover"], ["Sauna", "url(/img/sauna.webp) center/cover"], ["Comedy", "linear-gradient(135deg,#f2d27a,#c08a1e)"], ["Live music", "url(/img/gig.webp) center/cover"], ["Supper clubs", "url(/img/supper.webp) center/cover"], ["Cooking", "url(/img/ramen.webp) center/cover"], ["Salsa", "linear-gradient(135deg,#f0a58e,#b5482c)"], ["Author talks", "url(/img/bookstore.webp) center/cover"], ["Candle making", "linear-gradient(135deg,#f5e6c8,#c9a86a)"], ["Climbing", "linear-gradient(135deg,#c7d6c2,#5f7a58)"]];

const PICKS: Record<string, string> = { pottery: "wheel-101", tufting: "tuft-rug", pilates: "reformer-9", sauna: "sauna-social", comedy: "open-mic", music: "late-set", supper: "supper-club", cooking: "ramen-class", salsa: "salsa", author: "book-talk" };
const picksFor = (likes: string[]) => {
  const ids = Object.entries(PICKS).filter(([k]) => likes.some((x) => x.toLowerCase().includes(k))).map(([, v]) => v);
  return [...new Set([...ids, "wheel-101", "late-set", "sauna-social"])].slice(0, 3).map(L);
};

function Result({ t, onRestart }: { t: Taste; onRestart: () => void }) {
  const [loud, setLoud] = useState(t.loud);
  const likes = t.likes.length ? t.likes.slice(0, 2).join(", ") : "anything good";
  return (
    <div className="os-reveal mx-auto flex w-full max-w-[860px] flex-col gap-6">
      <div>
        <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-[#6b6b6b]">Your first watch</p>
        <p className="mt-3 text-[28px] font-medium leading-[1.45] tracking-[-0.01em]">Tell me when <u className="decoration-[#99d5ff] decoration-[3px] underline-offset-[6px]">{likes}</u> opens <u className="decoration-[#99d5ff] decoration-[3px] underline-offset-[6px]">{t.when}</u> near home, <u className="decoration-[#99d5ff] decoration-[3px] underline-offset-[6px]">{t.budget}</u>, for <u className="decoration-[#99d5ff] decoration-[3px] underline-offset-[6px]">{t.seats}</u>.</p>
        <p className="mt-2 text-[13px] text-[#6b6b6b]">Tap any underlined part in the chat later to change it.</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-6">
        <div>
          <p className="text-[14px] font-medium">Already open this week</p>
          <div className="mt-3 grid grid-cols-3 gap-3">
            {picksFor(t.likes).map((l) => (
              <div key={l.id} className="overflow-hidden rounded-[16px] border border-[#e1e3e4]">
                <div className="h-[96px]"><Art l={l} /></div>
                <div className="p-3"><p className="truncate text-[14px] font-medium">{l.title}</p><p className="mt-0.5 text-[12px] text-[#6b6b6b]">{l.neighborhood} · {price(l)}</p></div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2 rounded-[20px] bg-[#f8f8f8] p-4">
          <p className="text-[14px] font-medium">How often should I ping you?</p>
          {["Only when it's worth it", "A weekly roundup", "Everything that matches"].map((o) => (
            <button key={o} onClick={() => setLoud(o)} className={`flex items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-left text-[13.5px] ${loud === o ? "bg-white font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-[#6b6b6b]"}`}>
              <span className={`grid size-4 place-items-center rounded-full border-2 ${loud === o ? "border-[#000a14]" : "border-[#c4c7ca]"}`}>{loud === o && <span className="size-2 rounded-full bg-[#000a14]" />}</span>{o}
            </button>
          ))}
          <p className="px-1 pt-1 text-[12px] text-[#6b6b6b]">{loud === "Only when it's worth it" ? "About 1 a day at most, never in quiet hours." : loud === "A weekly roundup" ? "One message on Sundays." : "Every match, still never in quiet hours."}</p>
        </div>
      </div>
      <div className="rounded-[16px] border border-[#e1e3e4] p-4 text-[13px] text-[#6b6b6b]"><b className="font-medium text-[#000a14]">What you told us:</b> {[...t.likes, t.when, t.budget, t.seats].join(" · ")}. Saved to your Bilt profile. You can see or delete it anytime.</div>
      <div className="flex gap-3">
        <Link href="/desktop/chat?q=tonight" className="grid h-12 flex-1 place-items-center rounded-full bg-[#000a14] text-[15px] font-medium text-white">Start watching</Link>
        <button onClick={onRestart} className="h-12 rounded-full bg-[#f0f0f0] px-6 text-[15px] font-medium">Start over</button>
      </div>
    </div>
  );
}

function VariantA({ done }: { done: (t: Taste) => void }) {
  const [i, setI] = useState(0);
  const [t, setT] = useState(START);
  const [picked, setPicked] = useState<number | null>(null);
  const choose = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    setTimeout(() => { const nt = PAIRS[i].set(t, k); setT(nt); setPicked(null); if (i + 1 >= PAIRS.length) done(nt); else setI(i + 1); }, 380);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "ArrowLeft") choose(0); if (e.key === "ArrowRight") choose(1); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const p = PAIRS[i];
  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col items-center gap-6">
      <div className="flex w-full gap-1.5">{PAIRS.map((_, k) => <span key={k} className={`h-1 flex-1 rounded-full ${k <= i ? "bg-[#000a14]" : "bg-[#e1e3e4]"}`} />)}</div>
      <p className="text-[30px] font-medium tracking-[-0.01em]">{p.q}</p>
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-5">
        {[0, 1].map((k) => (
          <button key={k} onClick={() => choose(k)} style={{ order: k ? 3 : 1 }} className={`group relative h-[340px] overflow-hidden rounded-[28px] text-left transition-all duration-300 ${picked === k ? "scale-[1.03] ring-4 ring-[#99d5ff]" : picked !== null ? "scale-95 opacity-30" : "hover:-translate-y-1"}`}>
            <span className="absolute inset-0" style={{ background: p.img[k] }} />
            <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0" />
            <span className="absolute bottom-6 left-6 text-[26px] font-medium text-white">{p.a[k]}</span>
            <span className="absolute right-5 top-5 grid size-9 place-items-center rounded-full bg-white/90 text-[15px]">{k ? "→" : "←"}</span>
          </button>
        ))}
        <span style={{ order: 2 }} className="font-serif text-[22px] italic text-[#6b6b6b]">or</span>
      </div>
      <button onClick={() => (i + 1 >= PAIRS.length ? done(t) : setI(i + 1))} className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Either is fine</button>
    </div>
  );
}

function VariantB({ done }: { done: (t: Taste) => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [when, setWhen] = useState("6 to 8 PM");
  const [budget, setBudget] = useState("under $50");
  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6">
      <div className="text-center"><p className="text-[30px] font-medium tracking-[-0.01em]">Tap anything you&rsquo;d say yes to</p><p className="mt-1 text-[14px] text-[#6b6b6b]">Pick as many as you like. You can change this later.</p></div>
      <div className="grid grid-cols-6 gap-3">
        {TILES.map(([n, bg]) => {
          const on = sel.includes(n);
          return (
            <button key={n} onClick={() => setSel((s) => (on ? s.filter((x) => x !== n) : [...s, n]))} className={`relative h-[150px] overflow-hidden rounded-[20px] transition-transform ${on ? "scale-[0.96] ring-4 ring-[#000a14]" : "hover:-translate-y-0.5"}`}>
              <span className="absolute inset-0" style={{ background: bg }} /><span className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0" />
              <span className="absolute bottom-3 left-3 text-[15px] font-medium text-white">{n}</span>
              {on && <span className="absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full bg-white text-[13px] font-semibold">✓</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-6 text-[14px]">
        <span className="flex items-center gap-2"><span className="text-[#6b6b6b]">Usually free</span>{["6 to 8 PM", "after 8 PM", "weekends"].map((w) => <button key={w} onClick={() => setWhen(w)} className={`h-9 rounded-full px-3.5 font-medium ${when === w ? "bg-[#000a14] text-white" : "bg-[#f0f0f0]"}`}>{w}</button>)}</span>
        <span className="flex items-center gap-2"><span className="text-[#6b6b6b]">Spend</span>{["under $30", "under $50", "worth it"].map((b) => <button key={b} onClick={() => setBudget(b)} className={`h-9 rounded-full px-3.5 font-medium ${budget === b ? "bg-[#000a14] text-white" : "bg-[#f0f0f0]"}`}>{b}</button>)}</span>
      </div>
      <button disabled={!sel.length} onClick={() => done({ ...START, likes: sel.map((x) => x.toLowerCase()), when, budget })} className="mx-auto h-12 w-[320px] rounded-full bg-[#000a14] text-[15px] font-medium text-white disabled:opacity-30">{sel.length ? `Continue with ${sel.length}` : "Pick at least one"}</button>
    </div>
  );
}

const QS: { ask: string; opts: string[]; key: keyof Taste }[] = [
  { ask: "Hi Eileen. What does a good free night look like for you?", opts: ["Making something", "A show", "Working out", "Good food"], key: "likes" },
  { ask: "Nice. When are you usually free?", opts: ["6 to 8 PM", "after 8 PM", "weekends"], key: "when" },
  { ask: "Solo, or bringing someone?", opts: ["1 seat", "2 seats"], key: "seats" },
  { ask: "Last one: how much do you like to spend?", opts: ["under $30", "under $50", "worth it"], key: "budget" },
];
const LIKE_MAP: Record<string, string> = { "Making something": "pottery or tufting", "A show": "comedy or live music", "Working out": "pilates or climbing", "Good food": "supper clubs" };

function VariantC({ done }: { done: (t: Taste) => void }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [t, setT] = useState(START);
  const answer = (o: string) => {
    const q = QS[step];
    const nt = { ...t, [q.key]: q.key === "likes" ? [LIKE_MAP[o]] : o } as Taste;
    setT(nt); setAnswers((a) => [...a, o]);
    if (step + 1 >= QS.length) setTimeout(() => done(nt), 700); else setStep(step + 1);
  };
  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col gap-4">
      {QS.slice(0, step + 1).map((q, k) => (
        <div key={k} className="os-reveal flex flex-col gap-3">
          <p className="text-[17px] leading-[1.5]">{q.ask}</p>
          {answers[k] ? (
            <span className="self-end rounded-[16px] rounded-br-[6px] bg-[#000a14] px-4 py-2.5 text-[15px] text-white">{answers[k]}</span>
          ) : (
            <div className="flex flex-wrap gap-2">{q.opts.map((o) => <button key={o} onClick={() => answer(o)} className="h-10 rounded-full bg-[#f0f0f0] px-4 text-[14px] font-medium hover:bg-[#e6e6e6]">{o}</button>)}</div>
          )}
        </div>
      ))}
      {answers.length === QS.length && <p className="os-shimmer font-medium">Setting up your first watch</p>}
    </div>
  );
}

const VARIANTS = [["A", "This or that", "Six quick pairs, click or use ← →"], ["B", "Tap what you like", "One screen of photos, pick many"], ["C", "Concierge asks", "Four questions inside the chat"]] as const;

export default function Onboarding() {
  const [v, setV] = useState<"A" | "B" | "C">("A");
  const [taste, setTaste] = useState<Taste | null>(null);
  const [run, setRun] = useState(0);
  const restart = () => { setTaste(null); setRun((r) => r + 1); };
  const [intro, setIntro] = useState(false);
  const endIntro = useCallback(() => setIntro(false), []);
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#000a14]">
      <header className="flex items-center justify-between px-8 py-6">
        <div className="flex items-center gap-4"><RoundBtn icon="left" label="Back" href="/desktop" /><Wordmark /></div>
        <div className="flex items-center gap-1 rounded-full bg-[#f0f0f0] p-1">
          {VARIANTS.map(([k, n]) => <button key={k} onClick={() => { setV(k); restart(); }} title={VARIANTS.find((x) => x[0] === k)?.[2]} className={`h-9 rounded-full px-4 text-[13px] ${v === k ? "bg-white font-medium shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-[#6b6b6b]"}`}><span className="font-mono text-[11px] text-gold">{k}</span> {n}</button>)}
        </div>
        <span className="flex items-center gap-4"><button onClick={() => setIntro(true)} className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Replay intro</button><Link href="/desktop/chat" className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Skip for now</Link></span>
      </header>
      <div className="flex flex-col items-center pb-2 text-center">
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-gold"><Icon name="spark" size={13} />Set up your concierge · Experiment {v}</span>
        {!taste && <p className="mt-1 text-[13px] text-[#6b6b6b]">{VARIANTS.find((x) => x[0] === v)?.[2]}. Takes about 20 seconds.</p>}
      </div>
      {intro && <LaunchIntro onDone={endIntro} />}
      <main className="flex flex-1 items-start justify-center px-8 pb-16 pt-8" key={run + v}>
        {taste ? <Result t={taste} onRestart={restart} /> : v === "A" ? <VariantA done={setTaste} /> : v === "B" ? <VariantB done={setTaste} /> : <VariantC done={setTaste} />}
      </main>
    </div>
  );
}
