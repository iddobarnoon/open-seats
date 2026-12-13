import { describe, expect, it } from "vitest"
import { reservationStatus } from "../src/lib/reservation.ts"

describe("dashboard reservations", () => {
  it("keeps paid seats on the hosted checkout path until payment is verified", () => {
    expect(reservationStatus("held", null, false)).toBe("held")
    expect(reservationStatus("checkout_open", null, false)).toBe("held")
    expect(reservationStatus("paid", null, false)).toBe("confirming")
  })

  it("only reports a ticket after a real confirmation", () => {
    expect(reservationStatus("held", null, true)).toBe("confirming")
    expect(reservationStatus("booking", null, true)).toBe("confirming")
    expect(reservationStatus("confirmed", "confirmed", true)).toBe("booked")
    expect(reservationStatus("confirmed", "dry_run_complete", true)).toBe("practice")
    expect(reservationStatus("confirmed", "ready_for_merchant_payment", false)).toBe("merchant_payment")
    expect(reservationStatus("needs_attention", "failed", true)).toBe("attention")
    expect(reservationStatus("expired", null, false)).toBe("expired")
  })
})
