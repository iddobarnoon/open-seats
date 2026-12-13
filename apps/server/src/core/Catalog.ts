import { DateTime, Effect, Option } from "effect"
import {
  ListingNotFound, ListingUnavailable, Pricing, WatchNotFound,
  type Listing, type ListingDraft, type ListingFilter, type ListingId, type ListingStatus,
  type MemberUpdate, type MerchantRelease, type WatchId, type WatchRule
} from "@open-seats/domain"
import { ActivityFeed } from "../ActivityFeed.ts"
import { AppConfig } from "../AppConfig.ts"
import { IntentParser } from "../agent/IntentParser.ts"
import { matchesFilter, matchesRule, partySize, rankCandidates, windowsAllPast } from "./Matching.ts"
import { seedDrafts } from "./Seed.ts"
import type { Store } from "./Store.ts"

export const makeCatalog = Effect.fn("Marketplace.catalog")(function*(store: Store) {
  const config = yield* AppConfig
  const feed = yield* ActivityFeed
  const parser = yield* IntentParser
  const member = yield* store.transaction(Effect.gen(function*() {
    const first = yield* store.firstMember
    if (Option.isSome(first)) return first.value
    return yield* store.insertMember({
      displayName: "Bilt member", email: null, phone: null, homeNeighborhood: "New York", interests: [], preferences: null,
      saved: { listings: [], pledges: [] }
    })
  }))
  const currentMember = store.firstMember.pipe(Effect.map(Option.getOrThrow))
  const updateMember = Effect.fn("Marketplace.updateMember")(function*(patch: MemberUpdate) {
    const current = yield* currentMember
    return yield* store.updateMember(current, {
      displayName: patch.displayName ?? current.displayName,
      email: patch.email === undefined ? current.email : patch.email,
      phone: patch.phone === undefined ? current.phone : patch.phone,
      homeNeighborhood: patch.homeNeighborhood ?? current.homeNeighborhood,
      saved: patch.saved ?? current.saved,
      interests: patch.interests ?? current.interests,
      preferences: patch.preferences === undefined ? current.preferences : patch.preferences
    })
  }, store.transaction)

  const getListing = Effect.fn("Marketplace.getListing")(function*(id: ListingId) {
    const row = yield* store.findListing(id)
    if (Option.isNone(row)) return yield* new ListingNotFound({ id })
    return row.value
  })
  const getWatch = Effect.fn("Marketplace.getWatch")(function*(id: WatchId) {
    const row = yield* store.findWatch(id)
    if (Option.isNone(row)) return yield* new WatchNotFound({ id })
    return row.value
  })
  const searchListings = Effect.fn("Marketplace.searchListings")(function*(filter: ListingFilter) {
    const rows = yield* store.openUpcomingListings(yield* DateTime.now)
    return rows.filter((row) => matchesFilter(filter, row)).slice(0, Math.max(0, filter.limit ?? 60))
  })

  const hold = Effect.fn("Marketplace.hold")(function*(input: {
    listingId: ListingId; watchId?: WatchId | null | undefined; quantity?: number | undefined
  }) {
    const listing = yield* getListing(input.listingId)
    const now = yield* DateTime.now
    const quantity = input.quantity ?? 1
    if (listing.status !== "open" || DateTime.isLessThanOrEqualTo(listing.startsAt, now) ||
      !Number.isSafeInteger(quantity) || quantity < 1 || (listing.seatsLeft !== null && listing.seatsLeft < quantity)) {
      return yield* new ListingUnavailable({ id: listing.id, reason: "This session cannot accommodate that party." })
    }
    if (listing.sourceName === "partner-app" && quantity > (yield* store.bookingLimit(listing.id))) {
      return yield* new ListingUnavailable({ id: listing.id, reason: "This party exceeds the merchant’s booking limit." })
    }
    if (input.watchId) {
      const watch = yield* store.findWatch(input.watchId)
      if (Option.isNone(watch) || watch.value.status !== "active" ||
        (yield* store.orderedListingIds(input.watchId)).has(listing.id)) {
        return yield* new ListingUnavailable({ id: listing.id, reason: "This watch cannot hold the session again." })
      }
    }
    const seatsLeft = listing.seatsLeft === null ? null : listing.seatsLeft - quantity
    const remaining = yield* store.updateListing(listing, { seatsLeft, status: seatsLeft === 0 ? "sold_out" : "open" })
    const minutes = input.watchId ? Math.max(30, config.holdMinutes) : config.holdMinutes
    const order = yield* store.insertOrder({
      memberId: member.id, listingId: listing.id, watchId: input.watchId ?? null, quantity, status: "held",
      holdExpiresAt: DateTime.min(listing.startsAt, DateTime.add(now, { minutes })),
      amountCents: listing.openSeatPriceCents * quantity, pointsPrice: listing.pointsPrice * quantity,
      checkoutSessionId: null, checkoutPaymentId: null, booking: null, failureReason: null
    })
    const links = { payUrl: `${config.webOrigin}/pay/${order.id}`, orderUrl: `${config.webOrigin}/orders/${order.id}` }
    const activity = { memberId: member.id, orderId: order.id, listingId: listing.id, watchId: order.watchId, data: links }
    if (input.watchId) {
      const watch = yield* getWatch(input.watchId).pipe(Effect.orDie)
      yield* store.updateWatch(watch, { status: "fulfilled", fulfilledOrderId: order.id })
      yield* feed.publish({ ...activity, kind: "match", message: `Matched ${listing.title}.` })
    }
    yield* feed.publish({ ...activity, kind: "hold", message: `Held ${quantity} at ${listing.title}.` })
    return { order, listing: remaining }
  }, store.transaction)

  const runMatcher = store.transaction(Effect.gen(function*() {
    let matches = 0
    let holds = 0
    const now = yield* DateTime.now
    for (const watch of yield* store.watchesByStatus("active")) {
      if (windowsAllPast(watch.rule, now)) {
        yield* store.updateWatch(watch, { status: "expired" })
        continue
      }
      const ordered = yield* store.orderedListingIds(watch.id)
      const listings = yield* store.openUpcomingListings(now)
      const candidates = yield* Effect.filter(
        rankCandidates(listings.filter((row) => !ordered.has(row.id) && matchesRule(watch.rule, row))),
        row => row.sourceName === "partner-app"
          ? store.bookingLimit(row.id).pipe(Effect.map(limit => partySize(watch.rule) <= limit))
          : Effect.succeed(true)
      )
      if (watch.rule.autoHold) {
        const best = candidates[0]
        if (best) {
          yield* hold({ listingId: best.id, watchId: watch.id, quantity: partySize(watch.rule) }).pipe(Effect.orDie)
          matches++
          holds++
        }
      } else {
        const announced = yield* store.announcedListingIds(watch.id)
        for (const listing of candidates) {
          if (announced.has(listing.id)) continue
          yield* store.markAnnounced(watch.id, listing.id, now)
          yield* feed.publish({ kind: "match", message: `Found ${listing.title}.`, watchId: watch.id, listingId: listing.id })
          matches++
        }
      }
    }
    return { matches, holds }
  }))

  const createWatchFromRule = Effect.fn("Marketplace.createWatchFromRule")(function*(prompt: string, rule: WatchRule) {
    const watch = yield* store.insertWatch({ prompt, rule, memberId: member.id, status: "active", fulfilledOrderId: null })
    yield* feed.publish({ kind: "watch", message: rule.summary, watchId: watch.id })
    yield* runMatcher
    return yield* getWatch(watch.id).pipe(Effect.orDie)
  }, store.transaction)
  const createWatch = Effect.fn("Marketplace.createWatch")(function*(text: string, autoHold?: boolean) {
    const profile = yield* currentMember
    const rule = yield* parser.parseWatch({
      text, now: yield* DateTime.now, timeZone: config.timeZone, homeNeighborhood: profile.homeNeighborhood
    })
    return yield* createWatchFromRule(text, { ...rule, autoHold: autoHold ?? rule.autoHold })
  })
  const setAutoHold = Effect.fn("Marketplace.setAutoHold")(function*(id: WatchId, autoHold: boolean) {
    const watch = yield* getWatch(id)
    if ((watch.status !== "active" && watch.status !== "paused") || watch.rule.autoHold === autoHold) return watch
    yield* store.updateWatch(watch, { rule: { ...watch.rule, autoHold } })
    yield* feed.publish({ kind: "watch", message: autoHold ? "Automatic holds enabled." : "Notify only.", watchId: id })
    if (watch.status === "active" && autoHold) yield* runMatcher
    return yield* getWatch(id)
  }, store.transaction)
  const setWatchStatus = Effect.fn("Marketplace.setWatchStatus")(function*(id: WatchId, status: "active" | "paused" | "cancelled") {
    const watch = yield* getWatch(id)
    yield* store.updateWatch(watch, { status, fulfilledOrderId: null })
    if (status === "active") yield* runMatcher
    return yield* getWatch(id)
  }, store.transaction)

  const quote = (draft: Pick<ListingDraft, "startsAt" | "listPriceCents" | "capacity" | "seatsLeft">, now: DateTime.Utc) =>
    Pricing.quote({ ...draft, hoursUntilStart: (DateTime.toEpochMillis(draft.startsAt) - DateTime.toEpochMillis(now)) / 3_600_000 },
      { ...Pricing.defaultPricingOptions, pointsPerDollar: config.pointsPerDollar })

  const saveDraft = Effect.fn("Marketplace.saveDraft")(function*(draft: ListingDraft, now: DateTime.Utc) {
    const prior = Option.getOrNull(yield* store.findListingBySource(draft.sourceName, draft.sourceKey))
    const allocated = prior ? yield* store.seatsHeld(prior.id) : 0
    const seatsLeft = draft.seatsLeft === null ? null : Math.max(0, draft.seatsLeft - allocated)
    const status = prior?.status === "hidden" ? "hidden" : DateTime.isLessThanOrEqualTo(draft.startsAt, now)
      ? "expired" : seatsLeft === 0 ? "sold_out" : "open"
    const fields = { ...draft, ...quote({ ...draft, seatsLeft }, now), seatsLeft, status, lastSeenAt: now } satisfies Omit<Listing, "id" | "updatedAt" | "createdAt">
    const listing = prior ? yield* store.updateListing(prior, fields) : yield* store.insertListing(fields)
    yield* store.saveSupply(listing.id, draft.seatsLeft)
    return { listing, inserted: prior === null }
  })
  const upsertDrafts = Effect.fn("Marketplace.upsertDrafts")(function*(drafts: ReadonlyArray<ListingDraft>) {
    const now = yield* DateTime.now
    const rows = yield* Effect.forEach(drafts, (draft) => saveDraft(draft, now))
    const inserted = rows.filter((row) => row.inserted).length
    yield* runMatcher
    return { listings: yield* Effect.forEach(rows, ({listing}) => getListing(listing.id).pipe(Effect.orDie)), inserted, updated: rows.length - inserted }
  }, store.transaction)
  const releaseSeats = Effect.fn("Marketplace.releaseSeats")(function*(input: MerchantRelease) {
    const draft: ListingDraft = {
      ...input, source: "partner", sourceName: "partner", sourceKey: crypto.randomUUID(), sourceUrl: null, bookingUrl: null,
      bookingKind: "partner_direct", imageUrl: input.imageUrl ?? null, tags: [], address: input.address ?? null,
      endsAt: input.endsAt ?? null, seatsLeft: Math.min(Math.max(0, input.seatsLeft), Math.max(0, input.capacity)),
      capacity: Math.max(0, input.capacity), listPriceCents: Math.max(0, input.listPriceCents)
    }
    const { listing } = yield* saveDraft(draft, yield* DateTime.now)
    yield* feed.publish({ kind: "listing", message: `${listing.merchantName} released ${listing.title}.`, listingId: listing.id })
    yield* runMatcher
    return yield* getListing(listing.id).pipe(Effect.orDie)
  }, store.transaction)
  const updateListing = Effect.fn("Marketplace.updateListing")(function*(id: ListingId, patch: { seatsLeft?: number | undefined; status?: ListingStatus | undefined }) {
    const listing = yield* getListing(id)
    const seatsLeft = patch.seatsLeft === undefined ? listing.seatsLeft : Math.max(0, patch.seatsLeft)
    if (patch.seatsLeft !== undefined) yield* store.saveSupply(id, (seatsLeft ?? 0) + (yield* store.seatsHeld(id)))
    let status = patch.status ?? listing.status
    if (status === "open" && seatsLeft === 0) status = "sold_out"
    else if (!patch.status && status === "sold_out" && patch.seatsLeft !== undefined && patch.seatsLeft > 0) status = "open"
    yield* store.updateListing(listing, { seatsLeft, status })
    yield* runMatcher
    return yield* getListing(id)
  }, store.transaction)
  const expireStartedListings = store.transaction(Effect.gen(function*() {
    const now = yield* DateTime.now
    const rows = [...yield* store.listingsByStatus("open"), ...yield* store.listingsByStatus("sold_out")]
      .filter((row) => DateTime.isLessThanOrEqualTo(row.startsAt, now))
    yield* Effect.forEach(rows, (row) => store.updateListing(row, { status: "expired" }))
    return rows.length
  }))
  const expireStaleWatches = store.transaction(Effect.gen(function*() {
    const now = yield* DateTime.now
    const rows = [...yield* store.watchesByStatus("active"), ...yield* store.watchesByStatus("paused")]
      .filter((row) => windowsAllPast(row.rule, now))
    yield* Effect.forEach(rows, (row) => store.updateWatch(row, { status: "expired" }))
    return rows.length
  }))
  const repriceListings = store.transaction(Effect.gen(function*() {
    const now = yield* DateTime.now
    let changed = 0
    for (const row of yield* store.openUpcomingListings(now)) {
      if (row.sourceName === "partner-app") continue // Locked until class time.
      const price = quote(row, now)
      if (row.openSeatPriceCents === price.openSeatPriceCents && row.pointsPrice === price.pointsPrice) continue
      yield* store.updateListing(row, price)
      changed++
    }
    return changed
  }))
  const now = yield* DateTime.now
  if ((yield* store.countOpenUpcomingPartnerListings(now)) === 0) yield* upsertDrafts(seedDrafts(now, config.timeZone))

  return { currentMember, updateMember, getListing, searchListings, upsertDrafts, releaseSeats, updateListing,
    partnerListings: store.partnerListings, listWatches: store.allWatches, createWatch, createWatchFromRule,
    setAutoHold, setWatchStatus, hold, runMatcher, expireStartedListings, expireStaleWatches, repriceListings }
})
export type Catalog = Effect.Success<ReturnType<typeof makeCatalog>>
