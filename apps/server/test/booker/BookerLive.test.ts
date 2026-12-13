import { assert, describe, it } from "@effect/vitest"
import { Deferred, Effect, Fiber } from "effect"
import { Listing } from "@open-seats/domain"
import { Claude } from "../../src/Claude.ts"
import { Marketplace } from "../../src/core/Marketplace.ts"
import { makeBooker } from "../../src/booker/BookerLive.ts"
import { isBookingLocation, judgeClick, judgeKey, judgeText, makePolicy } from "../../src/booker/Safety.ts"
import { BrowserError, type BrowserBackend, type BrowserTool } from "../../src/booker/StringBrowser.ts"
import { makeWorld, potteryId } from "../http/fakes.ts"
import { callTools, scriptedClaude, toolUse } from "../agent/scriptedClaude.ts"

const bookingUrl = "https://lu.ma/coppersmith"
const page = `URL: ${bookingUrl}
- heading "Coppersmith workshop"
- textbox "Attendee email" [ref=e1]
- button "Register" [ref=e2]
- button "Continue" [ref=e3]`
const privateAttendee = { name: "Private Person", email: "private@attendee.example", phone: "5550100" }
const policy = makePolicy({
  mode: "dry_run", bookingKind: "free_rsvp", bookingUrl, quantity: 1, searchTerms: ["Coppersmith workshop"], attendee: privateAttendee
})
const getRequest = Effect.gen(function*() {
  const market = yield* Marketplace
  const {order, listing} = yield* market.hold({listingId: potteryId})
  return {
    order,
    listing: new Listing({ ...listing, title: "Coppersmith workshop", source: "scouted", sourceUrl: bookingUrl,
      bookingUrl, bookingKind: "free_rsvp" }),
    attendee: privateAttendee, mode: "dry_run" as const
  }
})
function browserFixture(snapshot: () => string) {
  const calls: Array<{tool: BrowserTool; args: Readonly<Record<string, unknown>>}> = []
  const lifecycle = {opened: 0, closed: 0}
  const backend: BrowserBackend = {
    open: () => Effect.acquireRelease(Effect.sync(() => {
      lifecycle.opened++
      return {
        id: "session", watchUrl: "https://watch.example/view",
        call: (tool: BrowserTool, args: Readonly<Record<string, unknown>>) => Effect.sync(() => {
          calls.push({ tool, args })
          return { ok: true, code: null, images: [], text: snapshot() }
        }),
        replayUrl: Effect.succeed(null), capturePng: () => Effect.fail(new BrowserError({ message: "No screenshot in fixture", code: null }))
      }
    }), () => Effect.sync(() => { lifecycle.closed++ }))
  }
  return { calls, lifecycle, backend }
}
const hooks = { onSession: () => Effect.void, onStep: () => Effect.void }

describe("Merchant booking boundaries", () => {
  it("sends only the dry-run identity, permits matching fields, and blocks sensitive or ambiguous controls", () => {
    assert.equal(policy.attendee.email, "test@openseats.example")
    assert.isFalse(judgeText(policy, "Email", privateAttendee.email).allowed)
    assert.isFalse(judgeText(policy, "Password", policy.attendee.email).allowed)
    assert.isFalse(judgeText(policy, "Card number", "4111111111111111").allowed)
    assert.isFalse(judgeText(policy, "Newsletter", policy.attendee.email).allowed)
    assert.isFalse(judgeText(policy, "Quantity", "2").allowed)
    assert.isTrue(judgeText(policy, "Attendee email", policy.attendee.email).allowed)
    for (const label of ["Continue", "Register", "Submit", "Create account", "Pay", "Subscribe"]) {
      const verdict = judgeClick(policy, { detailsEntered: false }, { ref: "e1", role: "button", label, states: [] },
        { finalCommit: false, notFinalReason: "The model thinks this opens a form" })
      assert.equal(verdict._tag, "Refuse")
    }
    assert.equal(judgeKey(policy, {detailsEntered: false}, "Enter")._tag, "Refuse")
    assert.isTrue(isBookingLocation("https://luma.com/coppersmith", bookingUrl))
    assert.isFalse(isBookingLocation("https://evil.example/coppersmith", bookingUrl))
    assert.isFalse(isBookingLocation("http://localhost/app", "http://localhost/app"))
  })

  it("limits Eventbrite availability checks to the selected event in a practice run", () => {
    const url = "https://www.eventbrite.com/e/ceramics-tickets-1234"
    const event = { ...policy, bookingUrl: url, timeOption: "12:00 PM - 5:00 PM" }
    const progress = { detailsEntered: false, pageUrl: url, choosingOptions: true }
    const button = (label: string) => ({ ref: "e1", role: "button", label, states: [] })
    const intent = { finalCommit: false, notFinalReason: "Show dates" }
    const check = button("Check availability")
    const slot = button("12:00 pm - 5:00 pm")
    assert.deepStrictEqual(judgeClick(event, progress, check, intent), { _tag: "Allow", commits: false })
    assert.deepStrictEqual(judgeClick(event, progress, slot, intent), { _tag: "Allow", commits: false })
    assert.equal(judgeClick(event, { ...progress, choosingOptions: false }, slot, intent)._tag, "Refuse")
    assert.equal(judgeClick(event, { ...progress, detailsEntered: true }, check, intent)._tag, "Refuse")
    assert.equal(judgeClick(event, { ...progress, pageUrl: url + "/other" }, check, intent)._tag, "Refuse")
    assert.equal(judgeClick({ ...event, mode: "live" }, progress, check, intent)._tag, "Refuse")
    for (const label of ["12:00 pm - 6:00 pm", "Check availability and pay", "Register", "Tickets"]) {
      assert.equal(judgeClick(event, progress, button(label), intent)._tag, "Refuse")
    }
  })

  it.effect("fills a synthetic email, stops before the first RSVP button, and closes the session", () => {
    const model = scriptedClaude([
      callTools(toolUse("type", "type_text", {ref: "e1", text: "test@openseats.example", note: "Entered the test email."})),
      callTools(toolUse("click", "click", {ref: "e2", final_commit: false, not_final_reason: "Opening a form", note: "Pressed register."}))
    ])
    const fake = browserFixture(() => page)
    return Effect.gen(function*() {
      const booker = makeBooker(fake.backend, yield* Claude, ".")
      const result = yield* booker.book(yield* getRequest, hooks)
      assert.equal(result.outcome, "dry_run_complete")
      assert.include(result.summary, "Register")
      assert.equal(result.browserSessionId, "session")
      assert.equal(fake.calls.filter((call) => call.tool === "browser_type").length, 1)
      assert.equal(fake.calls.filter((call) => call.tool === "browser_click").length, 0)
      assert.notInclude(JSON.stringify(model.requests), privateAttendee.email)
      assert.deepEqual(fake.lifecycle, {opened: 1, closed: 1})
    }).pipe(Effect.provide(model.layer), Effect.provide(makeWorld().layer))
  })

  it.effect("aborts when a redirect changes merchant before input", () => {
    const model = scriptedClaude([
      callTools(toolUse("type", "type_text", {ref: "e1", text: "test@openseats.example", note: "Typed email."}))
    ])
    let observations = 0
    const fake = browserFixture(() => observations++ === 0 ? page : page.replace(bookingUrl, "https://unrelated.example/login"))
    return Effect.gen(function*() {
      const booker = makeBooker(fake.backend, yield* Claude, ".")
      const result = yield* booker.book(yield* getRequest, hooks)
      assert.equal(result.outcome, "failed")
      assert.isFalse(fake.calls.some(({tool}) => tool === "browser_type"))
      assert.equal(fake.lifecycle.closed, 1)
    }).pipe(Effect.provide(model.layer), Effect.provide(makeWorld().layer))
  })

  it.effect("closes its browser when the caller interrupts", () => {
    const model = scriptedClaude([])
    const fake = browserFixture(() => page)
    return Effect.gen(function*() {
      const booker = makeBooker(fake.backend, yield* Claude, ".")
      const opened = yield* Deferred.make<void>()
      const fiber = yield* Effect.forkChild(booker.book(yield* getRequest, {
        ...hooks, onSession: () => Deferred.succeed(opened, undefined).pipe(Effect.andThen(Effect.never))
      }))
      yield* Deferred.await(opened)
      yield* Fiber.interrupt(fiber)
      assert.deepEqual(fake.lifecycle, {opened: 1, closed: 1})
    }).pipe(Effect.provide(model.layer), Effect.provide(makeWorld().layer))
  })
})
