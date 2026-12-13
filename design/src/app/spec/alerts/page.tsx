import { notFound } from "next/navigation";
import { Bubble, QuickReplies } from "@/components/concierge/Replies";

/* Alerts (Kaya, Dec 12: "yes we want to do alerts and stuff"). How Open Seats reaches a member outside the chat,
   and how it stays quiet. One rule above all: push only when waiting would cost the member the seat.
   Static mockups, no live time. Local only, like the other spec pages. */

function Lock({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 rounded-[28px] bg-[#1c1c1e] p-3 pb-5 text-white">
      <div className="pb-3 pt-2 text-center">
        <div className="text-[13px] text-white/60">Thursday, December 17</div>
        <div className="text-[54px] font-semibold leading-none tracking-[-0.03em]">4:12</div>
      </div>
      {children}
    </div>
  );
}

function Push({ title, body, actions }: { title: string; body: string; actions?: string[] }) {
  return (
    <div className="overflow-hidden rounded-[18px] bg-white/[0.14] backdrop-blur">
      <div className="flex gap-3 p-3">
        <div className="grid h-9 w-9 flex-none place-items-center rounded-[9px] bg-white text-[15px] font-bold text-black">B</div>
        <div className="min-w-0 flex-1">
          <div className="flex justify-between text-[13px]"><b className="font-semibold">Bilt Concierge</b><span className="text-white/50">now</span></div>
          <div className="text-[14px] font-semibold leading-snug">{title}</div>
          <div className="text-[14px] leading-snug text-white/80">{body}</div>
        </div>
      </div>
      {actions && (
        <div className="grid border-t border-white/10" style={{ gridTemplateColumns: `repeat(${actions.length},1fr)` }}>
          {actions.map((a, i) => (
            <div key={a} className={`py-2.5 text-center text-[14px] ${i ? "border-l border-white/10 text-white/70" : "font-semibold"}`}>{a}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function Island() {
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex h-[37px] w-[230px] items-center justify-between rounded-full bg-black px-4 text-[13px] text-white">
        <span className="font-semibold">Pottery · held</span>
        <span className="tabular-nums text-[#ff9f0a]">9:42</span>
      </div>
      <div className="w-full rounded-[22px] bg-[#1c1c1e] p-4 text-white">
        <div className="flex items-baseline justify-between">
          <b className="text-[15px] font-semibold">Wheel throwing for beginners</b>
          <span className="tabular-nums text-[22px] font-semibold text-[#ff9f0a]">9:42</span>
        </div>
        <div className="mt-0.5 text-[13px] text-white/60">Kiln &amp; Co. · Greenpoint · 2 seats</div>
        <div className="mt-1 text-[13px] text-white/60">Held · not paid yet</div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full w-[62%] rounded-full bg-[#ff9f0a]" /></div>
        <div className="mt-3 rounded-full bg-white py-2.5 text-center text-[14px] font-semibold text-black">Review held order</div>
      </div>
    </div>
  );
}

const LADDER = [
  ["1", "In the chat, silent", "Waits in the concierge until they open it", "Nice to know, not urgent"],
  ["2", "Weekly digest", "One message a week, in the chat", "Roundups, near misses, widening a watch"],
  ["3", "Push", "Lock screen", "A strong match to an active watch, likely gone before they'd open the app"],
  ["4", "Live Activity", "Dynamic Island and lock screen", "Only while a seat is held"],
];

type Spec = { n: string; name: string; level: string; when: string; rules: string; demo: React.ReactNode };

const SPECS: Spec[] = [
  {
    n: "1", name: "Match push", level: "Push", when: "A seat opens that fits an active watch in Let me know mode: day, category and budget all match, and it starts soon.",
    rules: "Says which watch it's for. Hold my seat holds without opening the app. Fewer like this is always one tap away. Never a second push for the same seat.",
    demo: <Lock><Push title="Thursday pottery just opened" body="Wheel throwing at Kiln & Co., Greenpoint · 7:30 tonight · 2 of 12 left · $42, was $70" actions={["Hold my seat", "Fewer like this"]} /></Lock>,
  },
  {
    n: "2", name: "Held for you", level: "Push", when: "A watch in Hold it for me mode just held a seat. The alert is good news, not a decision.",
    rules: "Leads with held, not paid. Review held order is the next step. Cancel is right there, so an unwanted auto-hold costs one tap.",
    demo: <Lock><Push title="I held 2 seats at Kiln & Co." body="Thursday pottery, 7:30 tonight. Held · not paid yet. Pay within 30 min to keep them." actions={["Review held order", "Cancel hold"]} /></Lock>,
  },
  {
    n: "3", name: "Hold countdown", level: "Live Activity", when: "While any hold is open, manual or by the agent.",
    rules: "The countdown is the hero. Never shows a charge. Ends the moment they pay, cancel, or the hold expires.",
    demo: <Island />,
  },
  {
    n: "4", name: "Waiting in the chat", level: "In the chat", when: "Something worth knowing that can wait: a near miss, a watch update.",
    rules: "No sound, no badge beyond the app's usual one. It's the first thing they see next time they open the concierge.",
    demo: (
      <div className="flex flex-col gap-3">
        <Bubble from="agent">While you were away, a tufting class opened Saturday, but it was $95 and your budget is $70. Still watching.</Bubble>
        <QuickReplies options={["Raise to $100", "Keep it at $70"]} />
      </div>
    ),
  },
  {
    n: "5", name: "Weekly roundup", level: "Digest", when: "Once a week, only if there's something to say. A quiet week with no near misses sends nothing.",
    rules: "Keeps thin-supply watches alive without fake urgency. Offers one way to widen, never three.",
    demo: (
      <div className="flex flex-col gap-3">
        <Bubble from="agent">Still watching for Thursday pottery. Nothing matched this week, but 2 opened in Williamsburg. Want me to include it?</Bubble>
        <QuickReplies options={["Add Williamsburg", "Keep Greenpoint only"]} />
      </div>
    ),
  },
  {
    n: "6", name: "Backing off", level: "In the chat", when: "They skipped the last two pushes for the same watch.",
    rules: "Said out loud, never changed silently. Easy to undo.",
    demo: (
      <div className="flex flex-col gap-3">
        <Bubble from="agent">You skipped the last two pottery alerts, so I&rsquo;ll send those in a weekly roundup instead. Want pushes back?</Bubble>
        <QuickReplies options={["Weekly is fine", "Keep pushing"]} />
      </div>
    ),
  },
  {
    n: "7", name: "Watch check-in", level: "In the chat", when: "A watch reaches its end date (7 days by default).",
    rules: "Old watches are where spam comes from. Nothing renews on its own.",
    demo: (
      <div className="flex flex-col gap-3">
        <Bubble from="agent">Your Thursday pottery watch ends today. Keep watching?</Bubble>
        <QuickReplies options={["Another week", "Every Thursday", "Stop"]} />
      </div>
    ),
  },
];

export default function Alerts() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-[1100px] px-6 pb-24">
      <section className="flex flex-col gap-3 pb-10 pt-14">
        <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.035em]">Alerts</h1>
        <p className="max-w-[64ch] text-[16px] text-ink-2">
          Proactive about what you asked for, quiet about everything else. Push only when waiting would cost the member the seat.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-8 border-t border-line py-10 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">The ladder</h2>
          <p className="text-[14px] text-ink-2">Each message climbs only as high as it needs to. Most of what the concierge knows lives at 1 and 2.</p>
          <div className="flex flex-col">
            {LADDER.map(([n, name, where, use]) => (
              <div key={n} className="grid grid-cols-[28px_1fr] gap-2 border-t border-line py-3 text-[14px]">
                <span className="text-ink-3">{n}</span>
                <div><b className="font-semibold">{name}</b> <span className="text-ink-3">· {where}</span><div className="text-ink-2">{use}</div></div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3">
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">What earns a push</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[14px]">
            <li>It matches an active watch. No watch, no push.</li>
            <li>It&rsquo;s a strong match: day, category and budget all fit.</li>
            <li>It&rsquo;s time-sensitive: likely gone before they&rsquo;d open the app.</li>
            <li>They&rsquo;re under budget: about 1 a day and 3 a week to start.</li>
          </ol>
          <h3 className="pt-3 text-[15px] font-semibold">Always</h3>
          <p className="text-[14px] text-ink-2">Quiet hours overnight. One-tap Fewer like this or Pause on every push. The cap rises only for members who keep holding.</p>
          <h3 className="pt-2 text-[15px] font-semibold">Never</h3>
          <p className="text-[14px] text-ink-2">Promos or feature news. Made-up scarcity. A second push for the same seat. A weak match just to look busy.</p>
        </div>
      </section>

      {SPECS.map((s) => (
        <article key={s.n} className="grid grid-cols-1 gap-8 border-t border-line py-10 md:grid-cols-[minmax(0,1fr)_430px]">
          <div className="flex flex-col gap-3">
            <span className="text-[13px] text-ink-3">{s.n.padStart(2, "0")} · {s.level}</span>
            <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{s.name}</h2>
            <dl className="flex flex-col gap-2 text-[14px]">
              <div><dt className="text-ink-3">When</dt><dd>{s.when}</dd></div>
              <div><dt className="text-ink-3">Rules</dt><dd>{s.rules}</dd></div>
            </dl>
          </div>
          <div className="flex justify-center rounded-[24px] bg-soft py-8">
            <div className="flex w-[358px] flex-col gap-3">{s.demo}</div>
          </div>
        </article>
      ))}

      <section className="border-t border-line py-10 text-[14px] text-ink-2">
        <b className="font-semibold text-ink">Measure:</b> push opt-outs and Fewer like this taps (guardrails), push to hold rate (value). Ignored pushes mean the bar is too low.
      </section>
    </div>
  );
}
