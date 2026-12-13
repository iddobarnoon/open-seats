import {
  Activity,
  BiltConnection,
  BiltProfile,
  Listing,
  ListingId,
  Member,
  Order,
  OrderId,
  ScoutSourceInfo,
  Watch,
  WatchId
} from "@open-seats/domain"
import { Option, Schema } from "effect"
import { nowMs, setClockOffset } from "../lib/clock.ts"
import { seedState } from "./seed.ts"

const BookingRun = Schema.Struct({
  orderId: OrderId,
  startedAt: Schema.Number,
  attempt: Schema.Int,
  applied: Schema.Int
})

export const FixtureState = Schema.Struct({
  version: Schema.Int,
  seededAt: Schema.Number,
  clockOffsetMs: Schema.Number,
  member: Member.json,
  bilt: BiltConnection,
  profile: Schema.NullOr(BiltProfile),
  listings: Schema.Array(Listing.json),
  orders: Schema.Array(Order.json),
  watches: Schema.Array(Watch.json),
  activity: Schema.Array(Activity.json),
  sources: Schema.Array(ScoutSourceInfo),
  bookingRuns: Schema.Array(BookingRun),
  paidCheckouts: Schema.Array(Schema.Struct({ orderId: OrderId, paidAt: Schema.Number })),
  pendingMatches: Schema.Array(Schema.Struct({ watchId: WatchId, dueAt: Schema.Number })),
  pendingScans: Schema.Array(Schema.Struct({ source: Schema.String, dueAt: Schema.Number })),
  failFirstAttempt: Schema.Array(ListingId)
})
export type FixtureState = typeof FixtureState.Type

export const STATE_VERSION = 5
const STORAGE_KEY = "open-seats.fixtures"
const MAX_AGE_MS = 4 * 60 * 60 * 1000

const codec = Schema.fromJsonString(FixtureState)
const decode = Schema.decodeUnknownOption(codec)
const encode = Schema.encodeSync(codec)

const read = (): FixtureState | null => {
  const raw = window.sessionStorage.getItem(STORAGE_KEY)
  if (raw === null) return null
  const decoded = decode(raw)
  if (Option.isNone(decoded)) return null
  const state = decoded.value
  if (state.version !== STATE_VERSION || Date.now() - state.seededAt > MAX_AGE_MS) return null
  return state
}

const write = (state: FixtureState): void => {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, encode(state))
  } catch {
  }
}

let current: FixtureState | null = null

export const getState = (): FixtureState => {
  if (current !== null) return current
  const stored = read()
  if (stored !== null) {
    setClockOffset(stored.clockOffsetMs)
    current = stored
    return stored
  }
  const seeded = seedState()
  setClockOffset(seeded.clockOffsetMs)
  current = seeded
  write(seeded)
  return seeded
}

export const setState = (update: (state: FixtureState) => FixtureState): FixtureState => {
  const next = update(getState())
  current = next
  write(next)
  return next
}

export const resetState = (): void => {
  window.sessionStorage.removeItem(STORAGE_KEY)
  current = null
  setClockOffset(0)
  getState()
}

export const uuid = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export const fixtureNow = (): number => {
  getState()
  return nowMs()
}
