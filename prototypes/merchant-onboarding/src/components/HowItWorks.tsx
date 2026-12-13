import TextApproval from "@/components/TextApproval";

const steps = [
  {
    title: "Set your rules once",
    body: "Floor price, release window, max seats per session, and the nights you never discount. About ten minutes, and nothing to migrate.",
  },
  {
    title: "Approve by text, or let it run",
    body: "A few hours before a slow session, Concierge texts you what it wants to release and why. Approve, edit, or skip it in one tap.",
  },
  {
    title: "Seats fill, you get paid",
    body: "Members nearby book through Bilt Checkout and earn points for showing up. Every week you get a recap: seats filled, revenue lift, who came back.",
  },
];

export default function HowItWorks() {
  return (
    <section id="how" className="border-t border-line">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 md:grid-cols-[1.1fr_1fr] md:px-10 md:py-28 lg:gap-20">
        <div>
          <p className="eyebrow mb-4">How it works</p>
          <h2 className="display max-w-xl text-3xl md:text-[44px]">
            No new dashboard. No public discounts. Just fewer empty seats.
          </h2>
          <ol className="mt-10 grid gap-6">
            {steps.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[40px_1fr] gap-4 border-line pt-5 [&:not(:first-child)]:border-t">
                <span className="eyebrow pt-1">0{i + 1}</span>
                <div>
                  <h3 className="text-lg font-normal tracking-tight">{s.title}</h3>
                  <p className="mt-1.5 text-[15px] leading-6 text-ink-soft">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="py-6">
          <TextApproval />
        </div>
      </div>
    </section>
  );
}
