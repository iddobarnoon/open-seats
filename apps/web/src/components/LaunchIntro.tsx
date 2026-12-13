import { useEffect, useState } from "react";
import { Icon, Wordmark } from "./Shell.tsx";
import { dollars, points } from "../lib/format.ts"

const SCENES = [
  { label: "Open Seats", ms: 2400 },
  { label: "Introducing", ms: 7500 },
  { label: "Every night", ms: 8200 },
  { label: "Your concierge", ms: 6000 },
  { label: "First dibs", ms: 6200 },
  { label: "Your week", ms: 8000 },
  { label: "Make it yours", ms: 0 }, // waits for "Get started"
]
const FADE_MS = 400

export const d = (ms: number) => ({ animationDelay: `${ms}ms` });

export const Title = ({ children, sub, delay = 0 }: { children: React.ReactNode; sub?: React.ReactNode; delay?: number }) => (
  <div className="text-center">
    <h1 className="os-rise text-[32px] md:text-[44px] font-normal leading-[1.1] tracking-[-0.02em]" style={d(delay)}>{children}</h1>
    {sub && <p className="os-rise mx-auto mt-3 max-w-[560px] text-[17px] leading-[1.45] text-[#6b6b6b]" style={d(delay + 200)}>{sub}</p>}
  </div>
);

function Logo() {
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="os-rise scale-[1.6]"><Wordmark /></div>
      <div className="grid grid-cols-6 gap-2.5">
        {Array.from({ length: 12 }).map((_, i) => <span key={i} className="os-light size-4 rounded-[5px]" style={d(350 + ((i * 7) % 12) * 70)} />)}
      </div>
      <p className="os-rise font-mono text-[12px] uppercase tracking-[0.3em] text-[#6b6b6b]" style={d(1100)}>Open Seats</p>
    </div>
  );
}

function Hero() {
  return (
    <div className="flex flex-col items-center gap-8">
      <Title sub="Last-minute seats at the classes, shows and hidden spots around your block. Only for Bilt members.">Introducing <span className="relative">Open Seats<span className="absolute left-full top-0 text-[0.55em]" aria-hidden>&trade;</span></span></Title>

      <div className="os-rise relative aspect-[516/340] w-[min(516px,90vw)] overflow-hidden rounded-[6px] bg-[#000a14]" style={d(400)}>
        <video src="/video/promo.mp4" poster="/video/promo-poster.jpg" autoPlay muted playsInline preload="auto" className="h-full w-full object-cover" />
      </div>
    </div>
  );
}

const SPOTS: [string, string, number, number][] = [
  ["/img/bookstore.webp", "Author talk · 7 PM", -9, -46],
  ["/img/ramen.webp", "Ramen class · 6 PM", 7, 42],
  ["/img/gig.webp", "Late set · 9:30 PM", -5, -24],
  ["/img/sauna.webp", "Bathhouse · 9 PM", 4, 26],
  ["/img/supper.webp", "Supper club · 8 PM", -2, -8],
  ["/img/pilates.webp", "Reformer · 7 PM", 1.5, 6],
];
const STACK_GAP = 130;
const SEATS = 10;
const OPEN = 4;
function EmptySeats() {
  const top = SPOTS.length - 1;
  const seatsAt = 300 + top * STACK_GAP + 600;
  return (
    <div className="flex items-center gap-20 max-md:flex-col max-md:gap-3 max-md:scale-75">
      <div className="max-w-[420px] text-left">
        <h1 className="os-rise text-[32px] md:text-[44px] font-normal leading-[1.1] tracking-[-0.02em]">Every night, great seats go empty</h1>
        <p className="os-rise mt-4 text-[17px] leading-[1.45] text-[#6b6b6b]" style={d(200)}>A canceled reformer spot. Two stools at the supper club. The last wheel at the pottery studio.</p>
      </div>

      <div className="flex flex-col items-center gap-14">
        <div className="relative h-[380px] w-[300px]">
          {SPOTS.map(([img, what, r, x], i) => (
            <div key={img} className="os-deal absolute inset-0 overflow-hidden rounded-[6px] bg-[#e1e4e6] shadow-[0_6px_18px_rgba(0,10,20,0.16)]" style={{ ["--r" as string]: `${r}deg`, ["--x" as string]: `${x}px`, ...d(300 + i * STACK_GAP) }}>

              <img src={img} alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/0 to-black/0" />
              <div className="absolute inset-x-4 bottom-4">
                <p className="text-[15px] font-medium text-white">{what}</p>
                {i === top && (
                  <div className="mt-2.5 flex gap-1.5">
                    {Array.from({ length: SEATS }).map((_, k) => {
                      const o = k - (SEATS - OPEN);
                      return <span key={k} className={`size-2.5 rounded-[3px] border-[1.5px] ${o >= 0 ? "vx-seat" : "border-white bg-white"}`} style={o >= 0 ? d(seatsAt + o * 260) : undefined} />;
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="os-rise flex items-center gap-2 text-[15px] text-[#6b6b6b]" style={d(seatsAt + (OPEN - 1) * 260 + 2900)}>
          <span className="size-2.5 rounded-[3px] bg-[#99d5ff]" />
          <span><b className="font-medium text-[#000a14]">{OPEN} open seats</b>, filled by Bilt members</span>
        </p>
      </div>
    </div>
  );
}

function MapScene() {
  const pins = [[38, 66], [52, 53], [61, 73], [30, 45], [70, 42]];
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="os-rise relative h-[340px] w-[300px] overflow-hidden rounded-[6px] bg-[#eef1f3]">
        <svg viewBox="0 0 300 340" className="absolute inset-0 h-full w-full" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round"><path d="M-10 80 310 140M40-10 120 350M190-10 160 350M-10 260 310 200M250-10 300 120M-10 170 120 150" /><path d="M0 300 C80 270 120 330 300 290" stroke="#cfe3f2" strokeWidth="26" /></svg>
        {pins.map(([x, y], i) => (
          <span key={i} className="os-drop absolute grid size-7 -translate-x-1/2 -translate-y-full place-items-center" style={{ left: `${x}%`, top: `${y}%`, ...d(500 + i * 220) }}>
            <svg viewBox="0 0 20 24" width="22" height="26"><path d="M10 23s8-7.5 8-13a8 8 0 1 0-16 0c0 5.5 8 13 8 13Z" fill="#2f6aa3" /><circle cx="10" cy="10" r="3" fill="#fff" /></svg>
          </span>
        ))}
        <div className="os-slide absolute left-3 right-3 top-3 flex items-center gap-2.5 rounded-[12px] bg-white p-2.5 shadow-[0_6px_20px_rgba(0,0,0,0.12)]" style={d(1700)}>
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#99d5ff]"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="#000a14" strokeWidth="1.4"><path d="M2.5 2.5h15v15h-15zM2.5 7.5h15M2.5 12.5h15M10 2.5v5M6.5 7.5v5M13.5 7.5v5M10 12.5v5" /></svg></span>
          <span className="min-w-0"><span className="block text-[13px] font-medium">Still Point Pilates · just opened</span><span className="block text-[11.5px] text-[#6b6b6b]">0.2 mi away · 2 seats left · 40% off</span></span>
        </div>
      </div>
      <Title delay={200} sub="Close to home, and only when you're actually free.">Your concierge spots them<br />the moment they open</Title>
    </div>
  );
}

function FirstDibs() {

  const cards = [
    { id: "pilates", title:"Reformer, all levels", merchantName:"Still Point Pilates", price:22, regular:38 },
    { id: "gig", title:"Late set: Mara Quinn trio", merchantName:"Third Rail", price:18, regular:30 },
    { id: "supper", title:"Neighborhood supper club", merchantName:"Table Nine", price:48, regular:80 }
  ]
  return (
    <div className="flex flex-col items-center gap-10">
      <Title sub="Bilt members see open seats first, at neighbor prices. Pay with points, Bilt Cash or your card.">Turn rent points into experiences</Title>
      <div className="flex gap-6 max-md:[&>div:not(:first-child)]:hidden">
        {cards.map((l, i) => (
          <div key={l.id} className="os-rise w-[250px] text-left" style={d(450 + i * 160)}>
            <div className="h-[300px] overflow-hidden rounded-[6px] bg-[#eef1f3]"><img src={`/img/${l.id}.webp`} alt="" className="size-full object-cover" /></div>
            <p className="mt-3.5 truncate text-[16px] font-medium">{l.title}</p>
            <p className="mt-0.5 text-[13.5px] text-[#6b6b6b]">{l.merchantName} · Tonight</p>

            <p className="mt-2.5 flex items-center gap-2 text-[14px]">
              <span className="os-pop rounded-full bg-[#99d5ff] px-3 py-1 text-[13.5px] font-semibold text-[#000a14]" style={d(1200 + i * 160)}>{points(l.price * 100)}</span>
              <span className="text-[#6b6b6b]">or <span className="font-medium text-[#000a14]">{dollars(l.price * 100)}</span></span>
              {l.regular > 0 && <span className="text-[#a0a3a6] line-through">{dollars(l.regular * 100)}</span>}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WEEK_PLAN: (string | null)[] = [null, "gig", null, "pilates", "supper", null, "sauna"];
const FILL_AT = 900;
const FILL_GAP = 650;
function WeekFills() {
  let n = 0;
  const order = WEEK_PLAN.map((id) => (id ? n++ : -1));
  return (
    <div className="flex flex-col items-center gap-9">
      <p className="os-rise flex items-center gap-2.5 text-[15px] text-[#6b6b6b]" style={d(200)}>
        <span className="grid size-7 place-items-center rounded-full bg-[#99d5ff] text-[#000a14]"><Icon name="bell" size={15} /></span>
        <span><b className="font-medium text-[#000a14]">Your concierge</b>, filling the evenings you&rsquo;re free</span>
      </p>
      <div className="flex gap-3">
        {WEEK.map((day, i) => {
          const id = WEEK_PLAN[i];
          const at = FILL_AT + (order[i] ?? 0) * FILL_GAP;
          return (
            <div key={day} className="os-rise flex flex-col items-center gap-2" style={d(100 + i * 60)}>
              <span className={`text-[13px] font-medium text-[#989898] ${id ? "vx-day" : ""}`} style={id ? d(at) : undefined}>{day}</span>
              <div className="relative grid h-[150px] w-[min(100px,10vw)] place-items-center overflow-hidden rounded-[6px] bg-[#f5f6f7]">
                {!id && <span className="text-[12px] text-[#c4c7ca]">Busy</span>}
                {id && <span className="vx-reveal absolute inset-0" style={d(at)}><img src={`/img/${id}.webp`} alt="" className="size-full object-cover" /></span>}
              </div>
            </div>
          );
        })}
      </div>
      <Title delay={FILL_AT + 3 * FILL_GAP + 900} sub="Tell it when you're free. It finds seats close to home, holds them at neighbor prices, and fills your week.">Your concierge fills your week</Title>
    </div>
  );
}

function MakeItYours({ onStart }: { onStart: () => void }) {

  return (
    <div className="flex flex-col items-center gap-8">
      <span className="os-pop relative grid size-[84px] place-items-center rounded-full bg-[#f0f7fe] text-[#000a14]" style={d(100)}>
        <span className="absolute inset-0 rounded-full animate-[os-ring_1.4s_ease-out_0.9s_1]" />
        <span className="animate-[vx-bell_.9s_ease-in-out_0.6s_both] origin-[50%_20%]"><Icon name="bell" size={40} /></span>
      </span>
      <Title delay={250} sub="Share a little about yourself so your concierge can get to know you and find experiences made for you.">Set up your concierge</Title>
      <button onClick={onStart} className="os-rise h-12 rounded-full bg-[#000a14] px-8 text-[15px] font-medium text-white transition-transform hover:scale-[1.02] active:scale-[0.98]" style={d(700)}>Get started</button>
    </div>
  );
}

export function LaunchIntro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches ? SCENES.length - 1 : 0);
  const [leaving, setLeaving] = useState(false);
  const last = SCENES.length - 1;
  const finish = () => setLeaving(true)

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(onDone, FADE_MS)
    return () => clearTimeout(timer)
  }, [leaving, onDone])

  useEffect(() => {
    if (leaving || i === last) return;
    const t = setTimeout(() => setI(i + 1), SCENES[i]?.ms);
    return () => clearTimeout(t);
  }, [i, last, leaving]);

  // Like stories: tap the left half to go back a scene, the right half to go forward. Arrow keys do the same.
  const step = (by: -1 | 1) => setI(n => Math.min(last, Math.max(0, n + by)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target instanceof Element && e.target.closest("button, a, input, video[controls]")) return;
    step(e.clientX < window.innerWidth / 2 ? -1 : 1);
  };

  const scene = [<Logo key="0" />, <Hero key="1" />, <EmptySeats key="2" />, <MapScene key="3" />, <FirstDibs key="4" />, <WeekFills key="5" />, <MakeItYours key="6" onStart={finish} />][i];

  return (
    <div style={{ transitionDuration: `${FADE_MS}ms` }} className={`fixed inset-0 z-50 flex flex-col bg-white text-[#000a14] transition-opacity ${leaving ? "opacity-0" : "opacity-100"}`}>

      <div className="absolute right-0 top-0 z-10 px-8 py-6">
        <button onClick={finish} className="text-[13px] text-[#6b6b6b] underline underline-offset-4">Skip intro</button>
      </div>
      <div key={i} onClick={onTap} className="flex flex-1 cursor-pointer select-none items-center justify-center px-8">{scene}</div>

      <div className="absolute inset-x-0 bottom-7 mx-auto flex w-[min(360px,86vw)] gap-1.5">
        {SCENES.map((s, k) => (
          <button key={s.label} onClick={() => setI(k)} aria-label={`Go to ${s.label}`} title={s.label} className="group flex-1 py-3 outline-none">
            <span className="block h-[3px] overflow-hidden rounded-full bg-[#e1e4e6] transition-[height,background-color] group-hover:h-[5px] group-hover:bg-[#d0d3d6]">
              {k < i ? <span className="block h-full w-full bg-[#000a14]" /> : k === i ? <span key={i} className="os-bar block h-full w-full bg-[#000a14]" style={{ animationDuration: `${s.ms}ms` }} /> : null}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
