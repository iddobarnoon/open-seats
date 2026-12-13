import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-10 px-6 py-16">
      <div>
        <p className="t-label text-muted">Bilt hackathon prototype</p>
        <h1 className="t-display mt-3">Open Seats</h1>
        <p className="t-h3 mt-4 max-w-2xl text-muted">
          Members turn points and Bilt Cash into local classes at a locked price. Studios fill seats that would have gone empty.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Link href="/member" className="rounded-[var(--radius-panel)] bg-primary p-8 text-on-primary shadow-float">
          <p className="t-label opacity-70">For members</p>
          <p className="t-h2 mt-2">Member app →</p>
          <p className="t-small mt-2 opacity-70">Your balance, a plan for this week, booking through Bilt Checkout.</p>
        </Link>
        <Link href="/partner" className="rounded-[var(--radius-panel)] bg-surface p-8 shadow-card">
          <p className="t-label text-muted">For studios</p>
          <p className="t-h2 mt-2">Partner app →</p>
          <p className="t-small mt-2 text-muted">Forecasts, fill / create / shift recommendations, approve by text, results.</p>
        </Link>
      </div>
    </main>
  );
}
