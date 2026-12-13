import Link from "next/link";
import { notFound } from "next/navigation";

/* The three concierge directions side by side (Kaya, Dec 12). Each opens in its own phone frame on the desk. */
const D = [
  { k: "a", name: "Cards in the thread", bet: "Closest to ChatGPT. A pick in words, then rich cards with their own actions. Tap a time and the card becomes the hold; a slim bar keeps it in view; refine chips re-run the search.", fixes: "Walls of text, actions that leave the chat.", risk: "Long threads. Leans on Bilt's chat being able to render custom cards." },
  { k: "b", name: "Ask less, know more", bet: "Starts from what Bilt already knows and asks only what's missing. The button shows the count as you tap; one toggle turns the search into a watch written as a sentence.", fixes: "No way to refine, generic answers. Strongest zero-party data story.", risk: "Feels more like a tool than a conversation. Needs real profile data to prefill well." },
  { k: "c", name: "Sheets over the chat", bet: "The thread stays light: short rows, a compare card, a small map. Depth opens as a sheet over the chat, and the result lands back in the thread.", fixes: "Leaving the chat for details, spot picking and holds.", risk: "Less glanceable in the thread. Two layers to design." },
];

export default function Directions() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div className="mx-auto max-w-[1100px] px-6 pb-24">
      <section className="flex flex-col gap-3 pb-10 pt-14">
        <h1 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.035em]">Concierge directions</h1>
        <p className="max-w-[64ch] text-[16px] text-ink-2">Three ways to make the concierge&rsquo;s answers helpful and keep every action inside the chat. All three share the hold rules and &ldquo;Why you&rsquo;re seeing this&rdquo;. They mix: B&rsquo;s ask can feed A&rsquo;s cards, and A&rsquo;s cards can open C&rsquo;s sheets.</p>
      </section>
      {D.map((d) => (
        <article key={d.k} className="grid grid-cols-1 gap-6 border-t border-line py-8 md:grid-cols-[120px_1fr]">
          <span className="text-[40px] font-semibold uppercase leading-none text-ink-3">{d.k}</span>
          <div className="flex flex-col gap-2 text-[14.5px]">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em]">{d.name}</h2>
            <p>{d.bet}</p>
            <p><span className="text-ink-3">Fixes: </span>{d.fixes}</p>
            <p><span className="text-ink-3">Risk: </span>{d.risk}</p>
            <Link href={`/directions/${d.k}`} className="pt-1 font-medium underline underline-offset-4">Open /directions/{d.k}</Link>
          </div>
        </article>
      ))}
    </div>
  );
}
