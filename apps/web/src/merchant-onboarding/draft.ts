import { Option, Schema } from "effect"
import { DEFAULT_FLOOR, MERCHANT_TYPES, NEIGHBORHOODS, defaultWeek } from "./merchants.ts"

export const STORAGE_KEY = "openseats.onboarding.v4"

const Draft = Schema.Struct({
  screen: Schema.Int,
  est: Schema.Struct({
    typeId: Schema.String,
    neighborhood: Schema.String,
    perWeek: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 80 })),
    spots: Schema.Int.check(Schema.isBetween({ minimum: 2, maximum: 60 })),
    booked: Schema.Int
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
    floor: Schema.Finite,
    releaseWindowHours: Schema.Int,
    maxSeatsPerSession: Schema.Int,
    maxPerBooking: Schema.Int,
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

/** The next 7:30 PM that is at least two hours away: a typical slow evening session. */
function defaultStart() {
  const d = new Date();
  d.setHours(19, 30, 0, 0);
  if (d.getTime() - Date.now() < 2 * 60 * 60 * 1000) d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function freshState(params: URLSearchParams): State {
  const type = typeById(params.get("type") ?? "pottery");
  const neighborhood = NEIGHBORHOODS.find(n => n.name === params.get("hood"))?.name ?? "Williamsburg";
  return {
    screen: 0,
    est: { typeId: type.id, neighborhood, ...defaultWeek(type) },
    business: { ...type.sample, typeId: type.id, neighborhood },
    goals: [],
    rules: {
      floor: DEFAULT_FLOOR,
      releaseWindowHours: 4,
      maxSeatsPerSession: 4,
      maxPerBooking: 2,
      neverRelease: ["Saturday nights"],
    },
    release: { title: type.chip.title, startsAt: defaultStart(), capacity: type.week.spots, seats: 4, price: type.avgPrice },
  };
}

export function loadState(params: URLSearchParams, screenCount: number): State {
  if (!params.get("type")) {
    try {
      const draft = decodeDraft(localStorage.getItem(STORAGE_KEY))
      if (Option.isSome(draft) && draft.value.screen >= 0 && draft.value.screen < screenCount) return draft.value
    } catch {
      // A storage restriction should not block setup.
    }
  }
  return freshState(params)
}
