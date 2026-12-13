import type { BookingOutcome, OrderStatus } from "../api/types.ts"

// String can finish a dry run without ever issuing a ticket.
export function reservationStatus(status: OrderStatus, outcome: BookingOutcome | null, free: boolean) {
  if (status === "held" || status === "checkout_open") return free ? "confirming" : "held"
  if (status === "paid" || status === "booking") return "confirming"
  if (status === "confirmed") {
    if (outcome === "confirmed") return "booked"
    if (outcome === "dry_run_complete") return "practice"
    if (outcome === "ready_for_merchant_payment") return "merchant_payment"
  }
  if (status === "cancelled" || status === "expired" || status === "refunded") return status
  return "attention"
}
