import Link from "next/link";
import { Announcement, LinkButton, Wordmark } from "@/components/ui";

const steps = [
  { n: "01", title: "Studio approves a fill", body: "Forecast says Thursday's wheel class will be 39% full. The owner texts YES." },
  { n: "02", title: "Seats go live at a locked price", body: "Nearby members with points or Bilt Cash see them in their weekly plan." },
  { n: "03", title: "Member books through Bilt Checkout", body: "The studio's dashboard shows the seat, the revenue and whether it's a new customer." },
];

export default function Home() {
  return (
    <>
      <Announcement />
      <header className="mx-auto flex h-[72px] w-full max-w-6xl items-center px-5">
        <Wordmark />
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-32 px-5 pb-32 pt-24">
        <section className="flex flex-col items-center gap-6 text-center">
          <h1 className="t-display">Turn points into a class this week.</h1>
          <p className="t-lead max-w-[700px]">
            Members spend Bilt points and Bilt Cash on local pottery, tufting and fitness classes at a price the studio locks in.
            Studios fill seats that would have gone empty.
          </p>
          <LinkButton href="/member" size="lg">Open the member app</LinkButton>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <Link href="/member" className="group flex min-h-[320px] flex-col justify-end rounded-[var(--radius-hero)] bg-primary p-10 text-on-primary shadow-float">
            <p className="t-small opacity-70">For members</p>
            <p className="t-h1 mt-2">Member app</p>
            <p className="t-body mt-2 opacity-70">Your balance, a plan for this week, booking through Bilt Checkout.</p>
            <span className="mt-6 grid h-10 w-10 place-items-center rounded-full bg-surface text-ink transition-transform group-hover:translate-x-1">→</span>
          </Link>
          <Link href="/partner" className="group flex min-h-[320px] flex-col justify-end rounded-[var(--radius-hero)] bg-surface p-10 shadow-float">
            <p className="t-small text-muted">For studios</p>
            <p className="t-h1 mt-2">Partner app</p>
            <p className="t-body mt-2 text-muted">Forecasts, fill / create / shift recommendations, approve by text, results.</p>
            <span className="mt-6 grid h-10 w-10 place-items-center rounded-full bg-primary text-on-primary transition-transform group-hover:translate-x-1">→</span>
          </Link>
        </section>

        <section className="flex flex-col gap-12">
          <div className="flex flex-col items-center gap-3 text-center">
            <h2 className="t-h1">How one seat gets filled</h2>
            <p className="t-lead">The demo loop, end to end.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.n} className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-hairline bg-surface p-8">
                <span className="t-mono text-[32px] leading-none tracking-[-1px] text-ink">{s.n}</span>
                <p className="t-h2">{s.title}</p>
                <p className="t-body text-muted">{s.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-4 border-t border-hairline px-5 pb-12 pt-16">
        <Wordmark />
        <p className="t-legal max-w-3xl">
          Prototype. Studios, classes, bookings and demand signals are simulated. Balances come from the Bilt MCP only when you connect your account, read-only.
          Checkout runs against Bilt staging, which moves no money.
        </p>
      </footer>
    </>
  );
}
