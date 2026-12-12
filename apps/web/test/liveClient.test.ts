import { DateTime } from "effect"
import { ListingId, OrderId } from "@open-seats/domain"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { failureOf, isApiError } from "../src/api/errors.ts"

interface Seen {
  readonly method: string
  readonly url: string
  readonly body: string | null
}

const listingJson = {
  id: "7b0d7a52-5a65-4a52-8d1c-0c9b5f0a1c11",
  source: "partner",
  sourceName: "partner",
  sourceKey: "kiln-1",
  sourceUrl: null,
  bookingUrl: null,
  bookingKind: "partner_direct",
  merchantName: "Kiln & Co.",
  title: "Wheel throwing for beginners",
  description: "Two hours at the wheel.",
  category: "pottery",
  tags: ["beginner"],
  imageUrl: null,
  neighborhood: "Murray Hill",
  address: null,
  startsAt: "2026-12-17T23:30:00.000Z",
  endsAt: null,
  capacity: 10,
  seatsLeft: 4,
  listPriceCents: 8500,
  openSeatPriceCents: 3400,
  pointsPrice: 3400,
  discountPct: 60,
  status: "open",
  lastSeenAt: "2026-12-12T15:00:00.000Z",
  createdAt: "2026-12-12T15:00:00.000Z",
  updatedAt: "2026-12-12T15:00:00.000Z"
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

describe("live client", () => {
  const seen: Array<Seen> = []
  let respond: (request: Seen) => Response = () => json(500, {})

  beforeEach(() => {
    seen.length = 0
    vi.stubGlobal("location", { origin: "http://open-seats.test" })
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const request: Seen = {
        method: init?.method ?? "GET",
        url: input instanceof Request ? input.url : input.toString(),
        body: typeof init?.body === "string" ? init.body : init?.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : null
      }
      seen.push(request)
      return respond(request)
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("encodes the query and decodes listings from the shared schema", async () => {
    const { makeLiveApi } = await import("../src/api/live.ts")
    const api = makeLiveApi()
    respond = () => json(200, [listingJson])

    const listings = await api.listings.list({
      category: "pottery",
      startsAfter: DateTime.makeUnsafe("2026-12-17T22:00:00.000Z")
    })

    const url = new URL(seen[0]?.url ?? "")
    expect(url.origin).toBe("http://open-seats.test")
    expect(url.pathname.replace(/\/$/, "")).toBe("/api/listings")
    expect(url.searchParams.get("category")).toBe("pottery")
    expect(url.searchParams.get("startsAfter")).toBe("2026-12-17T22:00:00.000Z")
    expect(listings).toHaveLength(1)
    const first = listings[0]
    expect(first?.title).toBe("Wheel throwing for beginners")
    expect(first === undefined ? null : DateTime.toEpochMillis(first.startsAt)).toBe(Date.parse(listingJson.startsAt))
    expect(first?.tags).toEqual(["beginner"])
  })

  it("turns a tagged error from the contract into an ApiError with its fields", async () => {
    const { makeLiveApi } = await import("../src/api/live.ts")
    const api = makeLiveApi()
    respond = () => json(409, { _tag: "PaymentNotCompleted", orderId: "o-1", sessionStatus: "OPEN" })

    const error: unknown = await api.orders.confirm(OrderId.make("o-1")).then(() => null, (cause: unknown) => cause)

    expect(seen[0]?.method).toBe("POST")
    expect(new URL(seen[0]?.url ?? "").pathname).toBe("/api/orders/o-1/confirm")
    expect(isApiError(error)).toBe(true)
    expect(failureOf(error, "PaymentNotCompleted")?.sessionStatus).toBe("OPEN")
    expect(isApiError(error) ? error.message : "").toContain("hasn't reported the payment")
  })

  it("sends payloads as JSON and reports an unreachable server readably", async () => {
    const { makeLiveApi } = await import("../src/api/live.ts")
    const api = makeLiveApi()
    respond = (request) => (request.url.endsWith("/api/orders") || request.url.endsWith("/api/orders/") ? json(404, { _tag: "ListingNotFound", id: "nope" }) : json(500, {}))

    const held: unknown = await api.orders.hold({ listingId: ListingId.make("nope"), quantity: 2 }).then(() => null, (cause: unknown) => cause)
    expect(JSON.parse(seen[0]?.body ?? "{}")).toEqual({ listingId: "nope", quantity: 2 })
    expect(failureOf(held, "ListingNotFound")?.id).toBe("nope")

    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch")
    })
    const down: unknown = await api.system.config().then(() => null, (cause: unknown) => cause)
    expect(isApiError(down) ? down.tag : "").toBe("HttpClientError")
    expect(isApiError(down) ? down.message : "").toContain("Can't reach the Open Seats server")
  })
})
