import { atLocalTime } from "../lib/time.ts"
import { DateTime, Option, Schema } from "effect"
import { DEFAULT_FLOOR, MERCHANT_TYPES, NEIGHBORHOODS, defaultWeek } from "./merchants.ts"

export const STORAGE_KEY = "openseats.onboarding.v4"
const sampleFields = ["name", "address", "bookingSystem"] as const

const Draft = Schema.Struct({
  screen: Schema.Int,
  version: Schema.optional(Schema.Literal(5)),
  editedProfileFields: Schema.optional(Schema.Array(Schema.Literals(sampleFields))),
  requestId: Schema.optional(Schema.String.check(Schema.isUUID(4))),
  studioId: Schema.optional(Schema.String),
  est: Schema.Struct({
    typeId: Schema.String,
    neighborhood: Schema.String,
    perWeek: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 80 })),
    spots: Schema.Int.check(Schema.isBetween({ minimum: 2, maximum: 60 })),
    booked: Schema.NullOr(Schema.Int)
  }),
  business: Schema.Struct({
    name: Schema.String,
    typeId: Schema.String,
    neighborhood: Schema.String,
    address: Schema.String,
    bookingSystem: Schema.String,
    since: Schema.String
  }),
  goals: Schema.Array(Schema.String).check(Schema.isMaxLength(3)),
  rules: Schema.Struct({
    floor: Schema.NullOr(Schema.Finite),
    releaseWindowHours: Schema.NullOr(Schema.Int),
    maxSeatsPerSession: Schema.NullOr(Schema.Int),
    maxPerBooking: Schema.NullOr(Schema.Int),
    neverRelease: Schema.Array(Schema.String)
  }),
  release: Schema.Struct({
    title: Schema.String,
    startsAt: Schema.String,
    capacity: Schema.Finite,
    seats: Schema.Finite,
    price: Schema.Finite
  })
})

export type State = typeof Draft.Type
const decodeDraft = Schema.decodeUnknownOption(Schema.fromJsonString(Draft))

export function typeById(id: string) {
  return MERCHANT_TYPES.find(m => m.id === id) ?? MERCHANT_TYPES[0]
}

// Older drafts have no edit history. Infer overrides before replacing the current sample.
function profileEdits(state: State) {
  const sample = typeById(state.business.typeId).sample
  return state.editedProfileFields ?? sampleFields.filter(key => state.business[key] !== sample[key])
}

export function updateProfile(state: State, business: State["business"]): State {
  const edited = profileEdits(state)
  return {
    ...state,
    business,
    editedProfileFields: sampleFields.filter(key => edited.includes(key) || business[key] !== state.business[key]),
    est: { ...state.est, neighborhood: business.neighborhood }
  }
}

export function updateEstimate(state: State, est: State["est"]): State {
  const { typeId, neighborhood } = est
  if (typeId === state.business.typeId) {
    return { ...state, est, business: { ...state.business, neighborhood } }
  }

  const type = typeById(typeId)
  const business = { ...type.sample, typeId, neighborhood }
  // A chosen value can match the next sample (e.g. Resy). Remember it across switches.
  const editedProfileFields = profileEdits(state)
  for (const key of editedProfileFields) business[key] = state.business[key]
  return {
    ...state,
    est,
    business,
    editedProfileFields,
    release: { ...state.release, title: type.chip.title, price: type.avgPrice, capacity: est.spots }
  }
}

/** The next 7:30 PM that is at least two hours away: a typical slow evening session. */
function defaultStart() {
  const now = Date.now()
  const zone = "America/New_York"
  const today = atLocalTime(now, zone, 0, 19, 30)
  const start = DateTime.toEpochMillis(today) - now < 2 * 3600000 ? atLocalTime(now, zone, 1, 19, 30) : today
  return DateTime.formatIsoZoned(DateTime.setZoneNamedUnsafe(start, zone)).slice(0, 16)
}

export function freshState(params: URLSearchParams): State {
  const type = typeById(params.get("type") ?? "pottery");
  const neighborhood = NEIGHBORHOODS.find(n => n.name === params.get("hood"))?.name ?? "Williamsburg";
  return {
    screen: 0,
    version: 5,
    requestId: crypto.randomUUID(),
    est: { typeId: type.id, neighborhood, ...defaultWeek(type), booked: null },
    business: { ...type.sample, typeId: type.id, neighborhood },
    goals: [],
    rules: {
      floor: null,
      releaseWindowHours: null,
      maxSeatsPerSession: null,
      maxPerBooking: null,
      neverRelease: [],
    },
    release: { title: type.chip.title, startsAt: defaultStart(), capacity: type.week.spots, seats: 4, price: type.avgPrice },
  };
}

// Prior drafts stored defaults before the corresponding questions had even been shown.
// Keep answers from reached steps and edited values when opening an older draft.
function migrateDraft(state: State): State {
  if (state.version === 5) return state
  const { screen, rules, est } = state
  return {
    ...state,
    version: 5,
    est: screen < 3 && est.booked === typeById(est.typeId).week.booked ? { ...est, booked: null } : est,
    rules: {
      floor: screen < 6 && (rules.floor === DEFAULT_FLOOR || rules.floor === 0.8) ? null : rules.floor,
      releaseWindowHours: screen < 5 && rules.releaseWindowHours === 4 ? null : rules.releaseWindowHours,
      maxSeatsPerSession: screen < 7 && rules.maxSeatsPerSession === 4 ? null : rules.maxSeatsPerSession,
      maxPerBooking: screen < 7 && rules.maxPerBooking === 2 ? null : rules.maxPerBooking,
      neverRelease: screen < 8 && rules.neverRelease.length === 1 && rules.neverRelease[0] === "Saturday nights" ? [] : rules.neverRelease,
    },
  }
}

export function loadState(params: URLSearchParams, screenCount: number): State {
  if (!params.get("type")) {
    try {
      const draft = decodeDraft(localStorage.getItem(STORAGE_KEY))
      if (Option.isSome(draft) && draft.value.screen >= 0 && draft.value.screen < screenCount) {
        const state = migrateDraft(draft.value)
        // Older drafts could reach “live” without ever publishing.
        if (state.requestId && (state.screen !== screenCount - 1 || state.studioId)) return state
        return { ...state, requestId: crypto.randomUUID(), screen: Math.min(state.screen, screenCount - 2) }
      }
    } catch {
      // A storage restriction should not block setup.
    }
  }
  return freshState(params)
}
