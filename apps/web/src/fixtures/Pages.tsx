import { OrderId } from "@open-seats/domain"
import { Link, useSearchParams } from "react-router"
import { dollars } from "../lib/format.ts"
import { fixtureControls } from "./api.ts"

export function FixtureCheckout() {
  const [params] = useSearchParams()
  const id = OrderId.make(params.get("order") ?? "")
  const view = fixtureControls.orderSummary(id)
  if (!view) return <p>Sample order unavailable.</p>
  return (
    <section className="mx-auto max-w-[440px] rounded-[24px] border border-line p-6">
      <span className="text-sm text-ink-2">Simulated checkout</span>
      <h1>{view.listing.title}</h1>
      <p>{dollars(view.order.amountCents)} · Local fixture order</p>
      <div className="mt-4 flex flex-col gap-3 text-center">
        <button
          className="h-12 rounded-full bg-ink text-white"
          onClick={() => {
            fixtureControls.payCheckout(id)
            location.assign("/orders/" + id + "?checkout=success")
          }}
        >
          Simulate payment
        </button>
        <Link to={"/orders/" + id + "?checkout=cancel"}>Return without paying</Link>
      </div>
    </section>
  )
}
export function FixtureLiveView() {
  const [params] = useSearchParams()
  return (
    <section className="mx-auto max-w-[440px] rounded-[24px] border border-line p-6">
      <span className="text-sm text-ink-2">Simulated merchant browser</span>
      <h2>{params.get("merchant")}</h2>
      <h3>{params.get("title")}</h3>
      <p>The sample booking is running in practice mode.</p>
    </section>
  )
}
