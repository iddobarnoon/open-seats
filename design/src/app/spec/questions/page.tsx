import { notFound } from "next/navigation";
import { GROUPS, QUESTIONS, type Step } from "@/lib/questions";

/* The question bank (Kaya, Dec 12): how the concierge works. Members ask in their own words; for each question,
   what it understood and the replies it sends, in order. "Play" opens it in the chat. Local only. */
const NAMES: Record<Step["t"], string> = {
  tool: "Working", say: "Answer", results: "Seat results", detail: "Seat detail", hold: "Hold receipt", ask: "Quick replies",
  watch: "Watch receipt", watchlist: "Watch list", order: "Order status", booking: "Booking result", profile: "Bilt profile", error: "Error",
};

export default function Questions() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-[1100px] px-6 pb-24">
      <section className="flex flex-col gap-4 pb-10 pt-14">
        <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.035em]">How the concierge works</h1>
        <div className="grid max-w-[900px] grid-cols-1 gap-x-10 gap-y-3 text-[15px] leading-[1.55] text-ink-2 md:grid-cols-2">
          <p>Members ask in their own words. The concierge reads when, what, where, budget and how many from the message, fills gaps from the Bilt profile (home neighborhood) and asks only when one missing detail would change the answer.</p>
          <p>Every reply opens with a sentence in words. A card follows only when there is something to look at or do. Anything it changes (a hold, a watch) comes back as a receipt. It never pays: checkout is always the member&rsquo;s tap.</p>
        </div>
      </section>
      {GROUPS.map((g) => (
        <section key={g.key} className="border-t border-line py-8">
          <div className="flex flex-col gap-1 pb-4">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{g.key}</h2>
            <p className="text-[14px] text-ink-3">{g.what}</p>
          </div>
          {QUESTIONS.filter((q) => q.group === g.key).map((q) => (
            <article key={q.id} className="grid grid-cols-1 gap-3 border-t border-line py-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_60px] md:gap-6">
              <p className="text-[16px] font-medium">&ldquo;{q.q}&rdquo;</p>
              <dl className="grid grid-cols-[70px_1fr] gap-x-2 gap-y-0.5 text-[13px]">
                {q.understands.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-3">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <ol className="flex flex-wrap items-start gap-1.5 text-[12.5px]">
                {q.steps.map((s, i) => (
                  <li key={i} className="rounded-full bg-soft px-2.5 py-1">
                    {NAMES[s.t]}
                  </li>
                ))}
              </ol>
              <a href={`/concierge?q=${q.id}`} target="_blank" className="text-[13.5px] font-medium underline underline-offset-4">
                Play
              </a>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
