import { assert, describe, it } from "@effect/vitest"
import { BiltRateLimited, type ChatMessage, ListingId, Order, OrderId, WatchId } from "@open-seats/domain"
import { DateTime, Effect, Schema } from "effect"
import { biltProfile, comedyId, now, potteryId } from "./fakes.ts"
import { jsonBody, TestApp } from "./harness.ts"

const WireError = Schema.Record(Schema.String, Schema.Unknown)

const WireListing = Schema.Struct({
  startsAt: Schema.String,
  createdAt: Schema.String,
  tags: Schema.Array(Schema.String),
  seatsLeft: Schema.NullOr(Schema.Number)
})

const WireOrderView = Schema.Struct({
  order: Schema.Struct({
    holdExpiresAt: Schema.String,
    booking: Schema.NullOr(Schema.Struct({
      mode: Schema.String,
      steps: Schema.Array(Schema.Struct({ at: Schema.String, text: Schema.String }))
    }))
  }),
  listing: WireListing
})

const withApp = Effect.provide(TestApp.layer())

const redirectUrl = "http://localhost:45454/callback?code=the-code&state=the-state&session_state=abc"

describe("system", () => {
  it.effect("health", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      assert.deepStrictEqual(yield* client.system.health(), { ok: true })
    }).pipe(withApp))

  it.effect("config reports the settings and which services have keys", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      assert.deepStrictEqual(yield* client.system.config(), {
        bookerMode: "dry_run",
        holdMinutes: 10,
        pointsPerDollar: 100,
        timeZone: "America/New_York",
        services: { claude: true, string: false, biltCheckout: true }
      })
    }).pipe(withApp))

  it.effect("config follows the environment", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const config = yield* client.system.config()
      assert.strictEqual(config.bookerMode, "live")
      assert.strictEqual(config.holdMinutes, 3)
      assert.deepStrictEqual(config.services, { claude: false, string: true, biltCheckout: true })
    }).pipe(Effect.provide(TestApp.layer({
      env: { BOOKER_MODE: "live", HOLD_MINUTES: "3", STRING_API_KEY: "sk-string", ANTHROPIC_API_KEY: "" }
    }))))
})

describe("listings", () => {
  it.effect("list passes the decoded filters to the marketplace", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const startsAfter = DateTime.makeUnsafe("2026-12-17T22:00:00.000Z")
      const listings = yield* client.listings.list({
        query: { q: "wheel", category: "pottery", neighborhood: "Williamsburg", startsAfter, maxPoints: 5000, limit: 5 }
      })
      assert.deepStrictEqual(listings.map((listing) => listing.id), [potteryId])
      assert.deepStrictEqual(world.marketplace.filters, [{
        q: "wheel",
        category: "pottery",
        neighborhood: "Williamsburg",
        startsAfter,
        maxPoints: 5000,
        limit: 5
      }])
    }).pipe(withApp))

  it.effect("list with no filters", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const listings = yield* client.listings.list({ query: {} })
      assert.strictEqual(listings.length, 1)
      assert.deepStrictEqual(world.marketplace.filters, [{}])
    }).pipe(withApp))

  it.effect("get returns the listing with times as DateTime", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const listing = yield* client.listings.get({ params: { id: potteryId } })
      assert.strictEqual(listing.title, "Wheel Throwing for Beginners")
      assert.deepStrictEqual(listing.tags, ["beginner", "hands-on"])
      assert.strictEqual(DateTime.formatIso(listing.startsAt), "2026-12-17T23:00:00.000Z")
    }).pipe(withApp))

  it.effect("get fails with ListingNotFound (404) for an unknown id", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const error = yield* client.listings.get({ params: { id: ListingId.make("nope") } }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "ListingNotFound")

      const response = yield* request("/api/listings/nope")
      assert.strictEqual(response.status, 404)
      assert.deepStrictEqual(yield* jsonBody(WireError)(response), { _tag: "ListingNotFound", id: "nope" })
    }).pipe(withApp))

  it.effect("on the wire a listing is plain JSON: ISO times, tags as an array", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request(`/api/listings/${potteryId}`)
      assert.strictEqual(response.status, 200)
      assert.match(response.headers.get("content-type") ?? "", /application\/json/)
      const body = yield* jsonBody(WireListing)(response)
      assert.strictEqual(body.startsAt, "2026-12-17T23:00:00.000Z")
      assert.strictEqual(body.createdAt, "2026-12-12T15:00:00.000Z")
      assert.deepStrictEqual(body.tags, ["beginner", "hands-on"])
      assert.strictEqual(body.seatsLeft, 4)
    }).pipe(withApp))
})

describe("me", () => {
  it.effect("get before Bilt is connected", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const me = yield* client.me.get()
      assert.strictEqual(me.member.displayName, "Sam")
      assert.strictEqual(me.bilt.connected, false)
      assert.isNull(me.profile)
      assert.deepStrictEqual(world.bilt.profileCalls, [])
    }).pipe(withApp))

  it.effect("get with Bilt connected includes the profile", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      world.bilt.connected = true
      const me = yield* client.me.get()
      assert.strictEqual(me.bilt.connected, true)
      assert.strictEqual(me.bilt.toolCount, 2)
      assert.deepStrictEqual(me.profile, biltProfile)
      assert.deepStrictEqual(world.bilt.profileCalls, [{ refresh: false }])
    }).pipe(withApp))

  it.effect("get still answers when Bilt is rate-limited", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      world.bilt.connected = true
      world.bilt.profile = Effect.fail(new BiltRateLimited({ retryAfterSeconds: 30 }))
      const me = yield* client.me.get()
      assert.strictEqual(me.bilt.connected, true)
      assert.isNull(me.profile)
    }).pipe(withApp))

  it.effect("get still answers when reading the profile blows up", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      world.bilt.connected = true
      world.bilt.profile = Effect.die(new Error("unexpected Bilt response"))
      const me = yield* client.me.get()
      assert.isNull(me.profile)
    }).pipe(withApp))

  it.effect("saves onboarding choices and preserves them across unrelated profile edits", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      assert.isNull((yield* client.me.get()).member.preferences)
      const preferences = {
        availability: ["Tue-Morning", "Sat-Late"], partySize: 2, budgetDollars: 45, alerts: "weekly"
      } as const
      const updated = yield* client.me.update({ payload: { interests: ["Pilates"], preferences } })
      assert.deepStrictEqual(updated.preferences, preferences)
      yield* client.me.update({ payload: { displayName: "Alex" } })
      const { member } = yield* client.me.get()
      assert.deepStrictEqual(member.interests, ["Pilates"])
      assert.deepStrictEqual(member.preferences, preferences)
    }).pipe(withApp))

  it.effect("rejects invalid onboarding choices without updating the member", () =>
    Effect.gen(function*() {
      const { request, client } = yield* TestApp
      const valid = { availability: ["Sun-Late"], partySize: 1, budgetDollars: null, alerts: "every" }
      for (const invalid of [
        { availability: ["Mon-Night"] }, { availability: ["Fri-Evening", "Fri-Evening"] },
        { partySize: 0 }, { budgetDollars: 12 }, { budgetDollars: 150 }, { alerts: "hourly" }
      ]) {
        const response = yield* request("/api/me", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ preferences: { ...valid, ...invalid } })
        })
        assert.strictEqual(response.status, 400)
      }
      assert.isNull((yield* client.me.get()).member.preferences)
    }).pipe(withApp))

  it.effect("update changes the member", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const member = yield* client.me.update({
        payload: { homeNeighborhood: "Astoria", interests: ["tufting", "comedy"], email: "sam@example.com" }
      })
      assert.strictEqual(member.homeNeighborhood, "Astoria")
      assert.deepStrictEqual(member.interests, ["tufting", "comedy"])
      assert.strictEqual(member.email, "sam@example.com")
      assert.strictEqual((yield* client.me.get()).member.homeNeighborhood, "Astoria")
    }).pipe(withApp))
})

describe("bilt", () => {
  it.effect("signIn returns the authorization URL", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const { authorizationUrl } = yield* client.bilt.signIn()
      assert.match(authorizationUrl, /^https:\/\/www\.bilt\.com\/.*client_id=hackathon-connector/)
    }).pipe(withApp))

  it.effect("complete takes the code and state out of the pasted URL", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const connection = yield* client.bilt.complete({ payload: { redirectUrl: `  ${redirectUrl}  ` } })
      assert.strictEqual(connection.connected, true)
      assert.deepStrictEqual(world.bilt.signIns, [{ code: "the-code", state: "the-state" }])
    }).pipe(withApp))

  it.effect("complete also accepts just the query string", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      yield* client.bilt.complete({ payload: { redirectUrl: "code=a%2Fb&state=s%201#top" } })
      assert.deepStrictEqual(world.bilt.signIns, [{ code: "a/b", state: "s 1" }])
    }).pipe(withApp))

  it.effect("after sign-in a member still on the default neighbourhood gets the one from Bilt", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      assert.strictEqual(world.marketplace.member.homeNeighborhood, "New York")
      yield* client.bilt.complete({ payload: { redirectUrl } })
      assert.strictEqual(world.marketplace.member.homeNeighborhood, "Williamsburg")
    }).pipe(withApp))

  it.effect("after sign-in a neighbourhood the member chose is kept", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      yield* client.me.update({ payload: { homeNeighborhood: "Astoria" } })
      yield* client.bilt.complete({ payload: { redirectUrl } })
      assert.strictEqual(world.marketplace.member.homeNeighborhood, "Astoria")
      assert.deepStrictEqual(world.bilt.profileCalls, [])
    }).pipe(withApp))

  it.effect("sign-in succeeds even when the profile cannot be read", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      world.bilt.profile = Effect.fail(new BiltRateLimited({ retryAfterSeconds: 30 }))
      const connection = yield* client.bilt.complete({ payload: { redirectUrl } })
      assert.strictEqual(connection.connected, true)
      assert.strictEqual(world.marketplace.member.homeNeighborhood, "New York")
    }).pipe(withApp))

  it.effect("complete explains what to paste when the code is missing (BiltAuthError, 502)", () =>
    Effect.gen(function*() {
      const { client, request, world } = yield* TestApp
      const error = yield* client.bilt.complete({
        payload: { redirectUrl: "http://localhost:45454/callback?state=the-state" }
      }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "BiltAuthError")
      assert.match(error.message, /does not have a code/)
      assert.match(error.message, /http:\/\/localhost:45454\/callback\?code=/)
      assert.deepStrictEqual(world.bilt.signIns, [])

      const nothing = yield* client.bilt.complete({ payload: { redirectUrl: "hello" } }).pipe(Effect.flip)
      assert.match(nothing.message, /does not have a code or a state/)

      const response = yield* request("/api/bilt/complete", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ redirectUrl: "http://localhost:45454/callback?code=only" })
      })
      assert.strictEqual(response.status, 502)
    }).pipe(withApp))

  it.effect("complete passes on the reason when Bilt sent an error back", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const error = yield* client.bilt.complete({
        payload: {
          redirectUrl: "http://localhost:45454/callback?error=access_denied&error_description=The+member+said+no"
        }
      }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "BiltAuthError")
      assert.match(error.message, /The member said no/)
      assert.deepStrictEqual(world.bilt.signIns, [])
    }).pipe(withApp))

  it.effect("complete passes on a rejected code", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const error = yield* client.bilt.complete({
        payload: { redirectUrl: "http://localhost:45454/callback?code=bad-code&state=s" }
      }).pipe(Effect.flip)
      assert.strictEqual(error.message, "Bilt did not accept the sign-in code.")
    }).pipe(withApp))

  it.effect("disconnect", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      world.bilt.connected = true
      const connection = yield* client.bilt.disconnect()
      assert.strictEqual(connection.connected, false)
      assert.isNull(connection.accessTokenExpiresAt)
    }).pipe(withApp))

  it.effect("tools lists Bilt's tools, or fails with BiltNotConnected (409)", () =>
    Effect.gen(function*() {
      const { client, request, world } = yield* TestApp
      const error = yield* client.bilt.tools().pipe(Effect.flip)
      assert.strictEqual(error._tag, "BiltNotConnected")
      assert.strictEqual((yield* request("/api/bilt/tools")).status, 409)

      world.bilt.connected = true
      const tools = yield* client.bilt.tools()
      assert.deepStrictEqual(tools.map((tool) => [tool.name, tool.mutates]), [
        ["get_points_balance", false],
        ["freeze_bilt_card", true]
      ])
    }).pipe(withApp))

  it.effect("refreshProfile asks Bilt again, and passes a rate limit through (429)", () =>
    Effect.gen(function*() {
      const { client, request, world } = yield* TestApp
      world.bilt.connected = true
      assert.deepStrictEqual(yield* client.bilt.refreshProfile(), biltProfile)
      assert.deepStrictEqual(world.bilt.profileCalls, [{ refresh: true }])

      world.bilt.profile = Effect.fail(new BiltRateLimited({ retryAfterSeconds: 30 }))
      const error = yield* client.bilt.refreshProfile().pipe(Effect.flip)
      assert.strictEqual(error._tag, "BiltRateLimited")
      assert.strictEqual((yield* request("/api/bilt/profile/refresh", { method: "POST" })).status, 429)
    }).pipe(withApp))
})

describe("watches", () => {
  it.effect("create, list, pause, resume and cancel", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const text = "free Thursday night, pottery or tufting, 5-9, book it for me"
      const watch = yield* client.watches.create({ payload: { text } })
      assert.strictEqual(watch.prompt, text)
      assert.strictEqual(watch.status, "active")
      assert.deepStrictEqual(watch.rule.categories, ["pottery", "tufting"])
      assert.strictEqual(DateTime.formatIso(watch.rule.windows[0]!.startsAt), "2026-12-17T22:00:00.000Z")

      assert.deepStrictEqual((yield* client.watches.list()).map((each) => each.id), [watch.id])
      assert.strictEqual((yield* client.watches.pause({ params: { id: watch.id } })).status, "paused")
      const changed = yield* client.watches.setAutoHold({ params: { id: watch.id }, payload: { autoHold: !watch.rule.autoHold } })
      assert.strictEqual(changed.status, "paused")
      assert.strictEqual(changed.id, watch.id)
      assert.strictEqual(changed.rule.autoHold, !watch.rule.autoHold)
      assert.strictEqual((yield* client.watches.resume({ params: { id: watch.id } })).status, "active")
      assert.strictEqual((yield* client.watches.cancel({ params: { id: watch.id } })).status, "cancelled")
    }).pipe(withApp))

  it.effect("create fails with IntentError (422) when the sentence has no time", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const error = yield* client.watches.create({ payload: { text: "something artsy" } }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "IntentError")

      const response = yield* request("/api/watches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: "something artsy" })
      })
      assert.strictEqual(response.status, 422)
      assert.deepStrictEqual(yield* jsonBody(WireError)(response), {
        _tag: "IntentError",
        message: "Tell me when you are free, e.g. Thursday 5-9pm."
      })
    }).pipe(withApp))

  it.effect("create passes an LlmError through", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const error = yield* client.watches.create({ payload: { text: "claude is down" } }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "LlmError")
    }).pipe(withApp))

  it.effect("a body that does not match the schema is a 400", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/watches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sentence: "free Thursday" })
      })
      assert.strictEqual(response.status, 400)
    }).pipe(withApp))

  it.effect("pause, resume and cancel fail with WatchNotFound (404) for an unknown id", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const params = { id: WatchId.make("nope") }
      assert.strictEqual((yield* client.watches.pause({ params }).pipe(Effect.flip))._tag, "WatchNotFound")
      assert.strictEqual((yield* client.watches.resume({ params }).pipe(Effect.flip))._tag, "WatchNotFound")
      assert.strictEqual((yield* client.watches.cancel({ params }).pipe(Effect.flip))._tag, "WatchNotFound")
      assert.strictEqual((yield* request("/api/watches/nope", { method: "DELETE" })).status, 404)
    }).pipe(withApp))
})

describe("orders", () => {
  it.effect("hold, list, get, checkout and confirm", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const held = yield* client.orders.hold({ payload: { listingId: potteryId, quantity: 2 } })
      assert.strictEqual(held.order.status, "held")
      assert.strictEqual(held.order.quantity, 2)
      assert.strictEqual(held.order.amountCents, 8000)
      assert.strictEqual(held.listing.id, potteryId)
      assert.strictEqual(DateTime.formatIso(held.order.holdExpiresAt), "2026-12-12T15:10:00.000Z")
      assert.deepStrictEqual(world.marketplace.holds, [{ listingId: potteryId, quantity: 2 }])

      const id = held.order.id
      assert.deepStrictEqual((yield* client.orders.list()).map((view) => view.order.id), [id])
      assert.deepStrictEqual(yield* client.orders.get({ params: { id } }), held)

      const launch = yield* client.orders.checkout({
        params: { id },
        payload: { returnOrigin: "http://localhost:4173" }
      })
      assert.strictEqual(launch.order.status, "checkout_open")
      assert.match(launch.launchUrl, /^https:\/\/staging\.biltrewards\.com\/checkout\/cs_test_1#launchCode=/)
      assert.deepStrictEqual(world.marketplace.checkouts, [{ id, returnOrigin: "http://localhost:4173" }])

      const confirmed = yield* client.orders.confirm({ params: { id } })
      assert.strictEqual(confirmed.order.status, "confirmed")
      assert.strictEqual(confirmed.order.booking?.outcome, "dry_run_complete")
      assert.deepStrictEqual(confirmed.order.booking?.steps, [{ at: now, text: "Opened the booking page" }])
    }).pipe(withApp))

  it.effect("checkout without a return origin", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const { order } = yield* client.orders.hold({ payload: { listingId: potteryId } })
      yield* client.orders.checkout({ params: { id: order.id }, payload: {} })
      assert.deepStrictEqual(world.marketplace.checkouts, [{ id: order.id, returnOrigin: undefined }])
    }).pipe(withApp))

  it.effect("cancel", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const { order } = yield* client.orders.hold({ payload: { listingId: potteryId } })
      const cancelled = yield* client.orders.cancel({ params: { id: order.id } })
      assert.strictEqual(cancelled.order.status, "cancelled")
      assert.strictEqual(cancelled.listing.id, potteryId)
    }).pipe(withApp))

  it.effect("retryBooking", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      const { order } = yield* client.orders.hold({ payload: { listingId: potteryId } })
      const stored = world.marketplace.orders.get(order.id)
      assert.isDefined(stored)
      world.marketplace.orders.set(order.id, new Order({ ...stored, status: "needs_attention" }))
      const retried = yield* client.orders.retryBooking({ params: { id: order.id } })
      assert.strictEqual(retried.order.status, "booking")
    }).pipe(withApp))

  it.effect("actions an order's state does not allow fail with InvalidOrderState (409)", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const { order } = yield* client.orders.hold({ payload: { listingId: potteryId } })
      const params = { id: order.id }

      const confirm = yield* client.orders.confirm({ params }).pipe(Effect.flip)
      assert.strictEqual(confirm._tag, "InvalidOrderState")
      assert.strictEqual((yield* client.orders.retryBooking({ params }).pipe(Effect.flip))._tag, "InvalidOrderState")

      yield* client.orders.cancel({ params })
      assert.strictEqual((yield* client.orders.cancel({ params }).pipe(Effect.flip))._tag, "InvalidOrderState")
      assert.strictEqual(
        (yield* client.orders.checkout({ params, payload: {} }).pipe(Effect.flip))._tag,
        "InvalidOrderState"
      )

      const response = yield* request(`/api/orders/${order.id}/cancel`, { method: "POST" })
      assert.strictEqual(response.status, 409)
      assert.deepStrictEqual(yield* jsonBody(WireError)(response), {
        _tag: "InvalidOrderState",
        orderId: order.id,
        status: "cancelled",
        action: "cancel"
      })
    }).pipe(withApp))

  it.effect("hold fails with ListingUnavailable (409) or ListingNotFound (404)", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const soldOut = yield* client.orders.hold({ payload: { listingId: comedyId } }).pipe(Effect.flip)
      assert.strictEqual(soldOut._tag, "ListingUnavailable")
      const missing = yield* client.orders.hold({ payload: { listingId: ListingId.make("nope") } }).pipe(Effect.flip)
      assert.strictEqual(missing._tag, "ListingNotFound")

      const hold = (listingId: string) =>
        request("/api/orders", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ listingId })
        })
      assert.strictEqual((yield* hold(comedyId)).status, 409)
      assert.strictEqual((yield* hold("nope")).status, 404)
    }).pipe(withApp))

  it.effect("get fails with OrderNotFound (404) for an unknown id", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const error = yield* client.orders.get({ params: { id: OrderId.make("nope") } }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "OrderNotFound")
      assert.strictEqual((yield* request("/api/orders/nope")).status, 404)
    }).pipe(withApp))

  it.effect("on the wire an order view is plain JSON, booking included", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const { order } = yield* client.orders.hold({ payload: { listingId: potteryId } })
      yield* client.orders.checkout({ params: { id: order.id }, payload: {} })
      yield* client.orders.confirm({ params: { id: order.id } })

      const response = yield* request(`/api/orders/${order.id}`)
      const body = yield* jsonBody(WireOrderView)(response)
      assert.strictEqual(body.order.holdExpiresAt, "2026-12-12T15:10:00.000Z")
      assert.strictEqual(body.order.booking?.mode, "dry_run")
      assert.deepStrictEqual(body.order.booking?.steps, [{
        at: "2026-12-12T15:00:00.000Z",
        text: "Opened the booking page"
      }])
      assert.strictEqual(body.listing.startsAt, "2026-12-17T23:00:00.000Z")
      assert.deepStrictEqual(body.listing.tags, ["beginner", "hands-on"])
    }).pipe(withApp))
})

describe("agent", () => {
  it.effect("chat sends the conversation to the concierge", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const reply = yield* client.agent.chat({
        payload: {
          messages: [
            { role: "user", content: "hi" },
            { role: "assistant", content: "Hello! When are you free?" },
            { role: "user", content: "Thursday evening" }
          ]
        }
      })
      assert.strictEqual(reply.reply, "I found a pottery class for \"Thursday evening\".")
      assert.deepStrictEqual(reply.actions, [{
        kind: "listings",
        listingIds: [potteryId],
        watchId: null,
        orderId: null
      }])
    }).pipe(withApp))

  it.effect("chat passes an LlmError through (502)", () =>
    Effect.gen(function*() {
      const { client, request } = yield* TestApp
      const messages: ReadonlyArray<ChatMessage> = [{ role: "user", content: "claude is down" }]
      const error = yield* client.agent.chat({ payload: { messages } }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "LlmError")
      const response = yield* request("/api/agent/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages })
      })
      assert.strictEqual(response.status, 502)
    }).pipe(withApp))
})

describe("activity", () => {
  it.effect("recent returns the latest entries, newest first", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      yield* world.feed.publish({ kind: "scan", message: "Scanning Eventbrite" })
      yield* world.feed.publish({ kind: "hold", message: "Held a seat at Mud Club", listingId: potteryId })
      yield* world.feed.publish({ kind: "booking", message: "Booking", data: { watchUrl: "https://live.example/1" } })

      const all = yield* client.activity.recent({ query: {} })
      assert.deepStrictEqual(all.map((entry) => entry.message), ["Booking", "Held a seat at Mud Club", "Scanning Eventbrite"])
      assert.deepStrictEqual(all[0]?.data, { watchUrl: "https://live.example/1" })
      assert.strictEqual(all[1]?.listingId, potteryId)

      const latest = yield* client.activity.recent({ query: { limit: 1 } })
      assert.deepStrictEqual(latest.map((entry) => entry.message), ["Booking"])
    }).pipe(withApp))
})

describe("merchant", () => {
  it.effect("listings, release and updateListing", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      assert.deepStrictEqual((yield* client.merchant.listings()).map((listing) => listing.id), [potteryId])

      const released = yield* client.merchant.release({
        payload: {
          merchantName: "Loop Studio",
          title: "Rug Tufting Workshop",
          description: "Make a small rug.",
          category: "tufting",
          neighborhood: "Bushwick",
          startsAt: DateTime.makeUnsafe("2026-12-18T23:30:00.000Z"),
          capacity: 8,
          seatsLeft: 3,
          listPriceCents: 9500
        }
      })
      assert.strictEqual(released.source, "partner")
      assert.strictEqual(released.title, "Rug Tufting Workshop")
      assert.strictEqual(DateTime.formatIso(released.startsAt), "2026-12-18T23:30:00.000Z")
      assert.isNull(released.endsAt)
      assert.strictEqual((yield* client.merchant.listings()).length, 2)

      const updated = yield* client.merchant.updateListing({
        params: { id: released.id },
        payload: { seatsLeft: 0, status: "sold_out" }
      })
      assert.strictEqual(updated.seatsLeft, 0)
      assert.strictEqual(updated.status, "sold_out")
    }).pipe(withApp))

  it.effect("updateListing fails with ListingNotFound (404) for an unknown id", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      const error = yield* client.merchant.updateListing({
        params: { id: ListingId.make("nope") },
        payload: { seatsLeft: 1 }
      }).pipe(Effect.flip)
      assert.strictEqual(error._tag, "ListingNotFound")
    }).pipe(withApp))

  it.effect("sources", () =>
    Effect.gen(function*() {
      const { client } = yield* TestApp
      assert.deepStrictEqual(yield* client.merchant.sources(), [{
        name: "eventbrite",
        description: "Events on Eventbrite with tickets still on sale",
        lastScanAt: now,
        lastFound: 3,
        lastError: null
      }])
    }).pipe(withApp))

  it.effect("scan starts a scan of one source, or of all", () =>
    Effect.gen(function*() {
      const { client, world } = yield* TestApp
      assert.deepStrictEqual(yield* client.merchant.scan({ payload: { source: "eventbrite" } }), { started: true })
      assert.deepStrictEqual(yield* client.merchant.scan({ payload: {} }), { started: true })
      assert.deepStrictEqual(world.marketplace.scans, ["eventbrite", undefined])
    }).pipe(withApp))
})
