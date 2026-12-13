import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { partnerHandler } from "@open-seats/partner/server"
import { openPartnerDatabase } from "../../src/partner/Inventory.ts"
import { onboard } from "../../src/partner/Onboard.ts"
import { jsonBody } from "../http/harness.ts"
import { assert, describe, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Result } from "effect"
import { TestClock } from "effect/testing"
import { BookingError, ListingId, PartnerReceipt, type ListingDraft, type WatchRule } from "@open-seats/domain"
import { AppConfig } from "../../src/AppConfig.ts"
import { ActivityFeed } from "../../src/ActivityFeed.ts"
import { KeyValueSql } from "../../src/db/KeyValueSql.ts"
import { ActivityFeedSql } from "../../src/db/ActivityFeedSql.ts"
import { SqlLive, SqlTest } from "../../src/db/Sql.ts"
import { BiltCheckout, type CheckoutSession, type CreateCheckoutInput } from "../../src/bilt/BiltCheckout.ts"
import { IntentParser } from "../../src/agent/IntentParser.ts"
import { Booker } from "../../src/booker/Booker.ts"
import { ScoutSources } from "../../src/scout/ScoutSources.ts"
import { Marketplace } from "../../src/core/Marketplace.ts"
import { MarketplaceJobs } from "../../src/core/MarketplaceJobs.ts"
import { MarketplaceLive } from "../../src/core/MarketplaceLive.ts"

const rule: WatchRule = {
  summary: "One seat at the test event", windows: [], categories: [], keywords: ["coppersmith"],
  neighborhoods: [], maxPoints: null, partySize: 1, autoHold: true
}

function world(database = SqlTest) {
  const calls: CreateCheckoutInput[] = []
  const scans: string[] = []
  const session = {
    sessionId: "staging-session", status: "OPEN", checkoutPaymentId: null, subtotalCents: null,
    expiresAt: null, launchUrl: "https://checkout.example/launch", launchCodeExpiresAt: null
  } satisfies CheckoutSession
  const state: {session: CheckoutSession; bookings: number; refunds: number; fail: boolean; refundStatus: string} =
    { session, bookings: 0, refunds: 0, fail: false, refundStatus: "SUCCEEDED" }
  const db = Layer.mergeAll(ActivityFeedSql, KeyValueSql).pipe(Layer.provideMerge(database))
  const layer = MarketplaceLive.pipe(Layer.provideMerge(Layer.mergeAll(db, AppConfig.layer,
    Layer.succeed(IntentParser, { parseWatch: () => Effect.succeed(rule) }),
    Layer.succeed(ScoutSources, {
      sources: [{ name: "test", description: "Workshops" }],
      scout: (name) => Effect.gen(function*() {
        scans.push(name)
        yield* Effect.sleep("1 second")
        return [yield* draft]
      })
    }),
    Layer.succeed(BiltCheckout, {
      createSession: (input) => Effect.sync(() => { calls.push(input); return state.session }),
      getSession: () => Effect.succeed(state.session),
      refund: () => Effect.sync(() => { state.refunds++; return { refundId: null, status: state.refundStatus } })
    }),
    Layer.succeed(Booker, {book: (request, hooks) => Effect.gen(function*() {
      assert.equal(request.mode, "dry_run")
      state.bookings++
      yield* hooks.onSession({ browserSessionId: "fake", watchUrl: null })
      yield* hooks.onStep("Located the registration page.")
      if (state.fail) return yield* new BookingError({message: "Sold out at the merchant."})
      return { mode: request.mode, outcome: "dry_run_complete", browserSessionId: "fake",
        watchUrl: null, replayUrl: null, confirmationCode: null, summary: "Stopped before RSVP.", screenshotPath: null, steps: [] }
    })})
  )))
  return { layer, state, calls, scans }
}
const draft = Effect.gen(function*() {
  const now = yield* DateTime.now
  return {
    source: "scouted", sourceName: "test", sourceKey: "workshop", sourceUrl: "https://example.com/test",
    bookingUrl: "https://example.com/test", bookingKind: "paid_ticket", merchantName: "Test Studio", title: "Coppersmith workshop",
    description: "Hammer a bowl.", category: "craft", tags: [], imageUrl: null, neighborhood: "SoHo",
    address: null, startsAt: DateTime.add(now, {hours: 4}), endsAt: null, capacity: 5, seatsLeft: 1, listPriceCents: 3000
  } satisfies ListingDraft
})
const add = Effect.gen(function*() {
  const market = yield* Marketplace
  const data = yield* draft
  const result = yield* market.upsertDrafts([data])
  const row = result.listings[0]
  assert.isDefined(row)
  return {listing: row, data, market}
})

describe("SQLite marketplace", () => {
  it.effect("persists and clears member preferences independently of other profile fields", () =>
    Effect.gen(function*() {
      const market = yield* Marketplace
      assert.isNull((yield* market.currentMember).preferences)
      const preferences = { availability: [], partySize: 1, budgetDollars: null, alerts: "daily" } as const
      yield* market.updateMember({ interests: ["Live music"], preferences })
      const saved = { listings: [], pledges: ["Thursday wheel throwing"] }
      yield* market.updateMember({ saved })
      yield* market.updateMember({ homeNeighborhood: "SoHo" })
      assert.deepStrictEqual((yield* market.currentMember).preferences, preferences)
      yield* market.updateMember({ preferences: null })
      const member = yield* market.currentMember
      assert.isNull(member.preferences)
      assert.deepStrictEqual(member.saved, saved)
      assert.deepStrictEqual(member.interests, ["Live music"])
    }).pipe(Effect.provide(world().layer)))

  it.effect("coalesces scans of a source and exposes its persisted result", () => {
    const test = world()
    return Effect.gen(function*() {
      const market = yield* Marketplace
      yield* Effect.all([market.startScan(), market.startScan("test")], { concurrency: 2 })
      yield* TestClock.adjust("1 second")
      assert.deepEqual(test.scans, ["test"])
      const info = (yield* market.scoutSources)[0]
      assert.equal(info?.lastFound, 1)
      assert.equal(info?.lastError, null)
      assert.equal((yield* market.searchListings({q: "coppersmith"})).length, 1)
    }).pipe(Effect.provide(test.layer))
  })

  it.effect("serializes competing last-seat holds and restores only current upstream supply", () => {
    const test = world()
    return Effect.gen(function*() {
      const {market, listing, data} = yield* add
      const attempts = yield* Effect.all([
        Effect.result(market.hold({listingId: listing.id})), Effect.result(market.hold({listingId: listing.id}))
      ], {concurrency: 2})
      assert.equal(attempts.filter(Result.isSuccess).length, 1)
      const won = attempts.find(Result.isSuccess)
      assert.isDefined(won)
      assert.equal((yield* market.getListing(listing.id)).seatsLeft, 0)
      yield* market.upsertDrafts([data])
      assert.equal((yield* market.getListing(listing.id)).seatsLeft, 0)
      yield* market.upsertDrafts([{ ...data, seatsLeft: 0 }])
      yield* market.cancelOrder(won.success.order.id)
      yield* market.cancelOrder(won.success.order.id)
      assert.equal((yield* market.getListing(listing.id)).seatsLeft, 0)
    }).pipe(Effect.provide(test.layer))
  })

  it.effect("honors a notify-only tap before a parser-suggested hold can run", () =>
    Effect.gen(function*() {
      const { market } = yield* add
      const watch = yield* market.createWatch("Tell me", false)
      assert.isFalse(watch.rule.autoHold)
      assert.equal(watch.status, "active")
      assert.equal((yield* market.listOrders).length, 0)
    }).pipe(Effect.provide(world().layer)))

  it.effect("switches one watch to automatic holds without duplicating it or resuming it", () =>
    Effect.gen(function*() {
      const { market } = yield* add
      const watch = yield* market.createWatchFromRule("Tell me", { ...rule, autoHold: false })
      yield* market.setWatchStatus(watch.id, "paused")
      const paused = yield* market.setAutoHold(watch.id, true)
      assert.equal(paused.status, "paused")
      assert.equal(paused.rule.autoHold, true)
      assert.equal((yield* market.listOrders).length, 0)
      yield* market.setAutoHold(watch.id, false)
      yield* market.setWatchStatus(watch.id, "active")
      assert.equal((yield* market.listOrders).length, 0)
      const held = yield* market.setAutoHold(watch.id, true)
      assert.equal(held.status, "fulfilled")
      yield* market.setAutoHold(watch.id, true)
      assert.equal((yield* market.listOrders).length, 1)
      assert.equal((yield* market.listWatches).length, 1)
    }).pipe(Effect.provide(world().layer)))

  it.effect("deduplicates notify matches and never re-holds an expired match", () => {
    const test = world()
    return Effect.gen(function*() {
      const {market, listing} = yield* add
      yield* market.createWatchFromRule("Tell me", { ...rule, autoHold: false })
      const watch = yield* market.createWatch("Hold for me")
      assert.equal(watch.status, "fulfilled")
      yield* market.runMatcher
      yield* TestClock.adjust("31 minutes")
      assert.equal((yield* (yield* MarketplaceJobs).sweepHolds).expired, 1)
      yield* market.runMatcher
      assert.equal((yield* market.getListing(listing.id)).seatsLeft, 1)
      assert.equal((yield* market.listOrders).length, 1)
      assert.equal((yield* market.listWatches).filter((row) => row.status === "active").length, 2)
      const feed = yield* ActivityFeed
      assert.equal((yield* feed.recent()).filter((event) => event.kind === "match").length, 2)
    }).pipe(Effect.provide(test.layer))
  })

  it.effect("verifies Bilt, protects still-payable expired holds, and books repeated callbacks only once", () => {
    const test = world()
    return Effect.gen(function*() {
      const {market, listing} = yield* add
      const {order} = yield* market.hold({listingId: listing.id})
      const launch = yield* market.startCheckout(order.id)
      assert.equal(launch.order.status, "checkout_open")
      yield* market.startCheckout(order.id)
      assert.deepEqual(test.calls[0], test.calls[1])
      assert.equal((yield* Effect.flip(market.confirmPayment(order.id)))._tag, "PaymentNotCompleted")
      yield* TestClock.adjust("11 minutes")
      assert.equal((yield* (yield* MarketplaceJobs).sweepHolds).expired, 0)
      test.state.session = { ...test.state.session, status: "COMPLETED", checkoutPaymentId: "paid" }
      yield* Effect.all([market.confirmPayment(order.id), market.confirmPayment(order.id)], {concurrency: 2})
      yield* TestClock.adjust(1)
      const done = yield* market.getOrder(order.id)
      assert.equal(done.order.status, "confirmed")
      assert.equal(done.order.booking?.outcome, "dry_run_complete")
      assert.equal(done.order.booking?.steps[0]?.text, "Located the registration page.")
      assert.equal(test.state.bookings, 1)
    }).pipe(Effect.provide(test.layer))
  })
  it.effect("confirms free partner reservations directly", () => {
    const test = world()
    return Effect.gen(function*() {
      const market = yield* Marketplace
      const input = yield* draft
      const listing = yield* market.releaseSeats({ ...input, listPriceCents: 0 })
      const {order} = yield* market.hold({listingId: listing.id})
      yield* market.confirmPayment(order.id)
      yield* TestClock.adjust(1)
      const done = yield* market.getOrder(order.id)
      assert.equal(done.order.status, "confirmed")
      assert.match(done.order.booking?.confirmationCode ?? "", /^OS-/)
      assert.equal(test.calls.length, 0)
      assert.equal(test.state.bookings, 0)
    }).pipe(Effect.provide(test.layer))
  })
  it.effect("keeps a pending refund out of retry and returns its seat once Bilt confirms", () => {
    const test = world()
    return Effect.gen(function*() {
      const {market,listing} = yield* add
      const {order} = yield* market.hold({listingId: listing.id})
      yield* market.startCheckout(order.id)
      test.state.session = { ...test.state.session, status: "COMPLETED", checkoutPaymentId: "paid" }
      test.state.fail = true
      test.state.refundStatus = "PROCESSING"
      yield* market.confirmPayment(order.id)
      yield* TestClock.adjust(1)
      assert.equal((yield* market.getOrder(order.id)).order.status, "needs_attention")
      assert.equal((yield* Effect.flip(market.retryBooking(order.id)))._tag, "InvalidOrderState")
      test.state.refundStatus = "SUCCEEDED"
      yield* (yield* MarketplaceJobs).sweepHolds
      assert.equal((yield* market.getOrder(order.id)).order.status, "refunded")
      assert.equal((yield* market.getListing(listing.id)).seatsLeft, 1)
    }).pipe(Effect.provide(test.layer))
  })
})

describe("partner marketplace integration", () => {
  it.effect("publishes once, preserves the locked quote and counts confirmed seats once", () =>
    Effect.gen(function*() {
      const dir = yield* Effect.acquireRelease(
        Effect.sync(() => mkdtempSync(join(tmpdir(), "partner-test-"))),
        dir => Effect.sync(() => rmSync(dir, { recursive: true, force: true }))
      )
      const config = yield* AppConfig.pipe(Effect.provide(AppConfig.layer))
      const test = world(SqlLive.pipe(Layer.provide(Layer.succeed(AppConfig, { ...config, dataDir: dir }))))
      yield* Effect.gen(function*() {
        const market = yield* Marketplace
        const open = () => Effect.acquireRelease(Effect.sync(() => openPartnerDatabase(dir)), db => Effect.sync(() => db.close()))
        const db = yield* open()
        const body = {
          requestId: crypto.randomUUID(), lat: 40.71, lng: -73.96, goals: ["fill-slow"],
          business: { name: "Test Clay", typeId: "pottery", neighborhood: "Williamsburg", address: "1 Test", bookingSystem: "Square" },
          rules: { floor: 0.7, releaseWindowHours: 4, maxSeatsPerSession: 4, maxPerBooking: 2, neverRelease: ["Saturday nights"] },
          release: { title: "Test throwing", startsAt: "2099-12-13T19:30", seats: 6, capacity: 12, price: 55 }
        }
        const now = yield* DateTime.now
        assert.equal(onboard(db, { ...body, release: { ...body.release, seats: 13 } }, now).status, 422)
        const published = onboard(db, body, now)
        assert.equal(published.status, 201)
        const receipt = yield* jsonBody(PartnerReceipt)(published)
        const resumed = yield* open()
        assert.deepStrictEqual(yield* jsonBody(PartnerReceipt)(onboard(resumed, body, now)), receipt)
        const handler = partnerHandler(resumed)
        const api = (path: string, init?: RequestInit) => Effect.promise(() =>
          handler(new Request("http://localhost/api/partner/" + receipt.studioId + path, init)))
        const totals = () => resumed.prepare("SELECT count(*) AS seats, sum(price_paid) AS revenue FROM booking WHERE studio_id = ?")
          .get(receipt.studioId)
        assert.equal((yield* api("/schedule")).status, 200)
        assert.equal((yield* api("/open-seats")).status, 200)
        const id = ListingId.make(receipt.listingId)
        assert.equal((yield* market.searchListings({ q: "Test throwing", limit: 200 })).length, 1)
        yield* (yield* MarketplaceJobs).repriceListings
        const listing = yield* market.getListing(id)
        assert.equal(DateTime.formatIso(listing.startsAt), "2099-12-14T00:30:00.000Z")
        assert.equal(listing.seatsLeft, 4)
        assert.equal(listing.pointsPrice, 3120)
        assert.equal(listing.openSeatPriceCents, 3900)
        assert.equal((yield* Effect.flip(market.hold({ listingId: id, quantity: 3 })))._tag, "ListingUnavailable")
        const hold = yield* market.hold({ listingId: id, quantity: 2 })
        assert.equal(totals()?.seats, 0)
        yield* market.cancelOrder(hold.order.id)
        assert.equal((yield* market.getListing(id)).seatsLeft, 4)
        const { order } = yield* market.hold({ listingId: id, quantity: 2 })
        yield* market.startCheckout(order.id)
        assert.equal(order.amountCents, 7800)
        test.state.session = { ...test.state.session, status: "COMPLETED", checkoutPaymentId: "paid" }
        yield* market.confirmPayment(order.id)
        yield* TestClock.adjust(1)
        yield* market.confirmPayment(order.id)
        assert.equal((yield* market.getOrder(order.id)).order.status, "confirmed")
        assert.equal(totals()?.seats, 2)
        assert.equal(totals()?.revenue, 78)
        assert.equal((yield* market.getListing(id)).seatsLeft, 2)
        assert.equal((yield* api("/insights?view=reports")).status, 200)
        assert.equal(resumed.prepare("SELECT booked FROM class_session WHERE studio_id = ?").get(receipt.studioId)?.booked, 2)
        assert.equal(test.state.bookings, 0)
      }).pipe(Effect.provide(test.layer))
    }))
})
