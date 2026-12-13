import { Schema } from "effect"

const bounded = (minimum: number, maximum: number) => Schema.Int.check(Schema.isBetween({ minimum, maximum }))
const label = Schema.String.check(Schema.isPattern(/\S/), Schema.isMaxLength(160))

export const PartnerSetup = Schema.Struct({
  requestId: Schema.String.check(Schema.isUUID(4)),
  business: Schema.Struct({
    name: label, typeId: Schema.Literals(["restaurant", "supper-club", "fitness", "pottery", "bathhouse",
      "sauna", "art", "music", "fashion", "comedy", "cooking", "dance"]),
    neighborhood: label, address: Schema.String.check(Schema.isMaxLength(300)), bookingSystem: label
  }),
  lat: Schema.Finite.check(Schema.isBetween({ minimum: -90, maximum: 90 })),
  lng: Schema.Finite.check(Schema.isBetween({ minimum: -180, maximum: 180 })),
  goals: Schema.Array(label).check(Schema.isMaxLength(3)),
  rules: Schema.Struct({
    floor: Schema.Finite.check(Schema.isBetween({ minimum: 0.5, maximum: 0.9 })),
    releaseWindowHours: Schema.Literals([2, 4, 24, 48]),
    maxSeatsPerSession: bounded(1, 30),
    maxPerBooking: bounded(1, 8),
    neverRelease: Schema.Array(Schema.Literals(["Friday nights", "Saturday nights", "Weekend mornings", "Holidays"]))
  }),
  release: Schema.Struct({
    title: label,
    startsAt: Schema.String.check(Schema.isPattern(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)),
    capacity: bounded(1, 100000),
    seats: bounded(1, 100000),
    price: Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 100000 }))
  })
})
export type PartnerSetup = typeof PartnerSetup.Type

export const PartnerReceipt = Schema.Struct({ studioId: Schema.String, listingId: Schema.String })
