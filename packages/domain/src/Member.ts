import { Schema } from "effect"
import { Model } from "effect/schema"
import { ListingId, MemberId } from "./Ids.ts"

const Saved = Schema.Struct({
  listings: Schema.Array(ListingId).check(Schema.isUnique()),
  pledges: Schema.Array(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200))).check(Schema.isUnique())
})

const AvailabilitySlot = Schema.String.check(
  Schema.isPattern(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)-(Morning|Afternoon|Evening|Late)$/)
)

export const MemberPreferences = Schema.Struct({
  workNeighborhood: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(160))),
  availability: Schema.Array(AvailabilitySlot).check(Schema.isMaxLength(28), Schema.isUnique()),
  partySize: Schema.Literals([1, 2]),
  budgetDollars: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 10, maximum: 145 }), Schema.isMultipleOf(5))),
  alerts: Schema.Literals(["daily", "weekly", "every"]),
  instructions: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(2000))),
  less: Schema.optionalKey(Schema.Array(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(512))))
})
export type MemberPreferences = typeof MemberPreferences.Type

export class Member extends Model.Class<Member>("Member")({
  id: Model.UuidV4Insert(MemberId),
  displayName: Schema.String,
  email: Schema.NullOr(Schema.String),
  phone: Schema.NullOr(Schema.String),
  homeNeighborhood: Schema.String,
  interests: Model.JsonFromString(Schema.Array(Schema.String)),
  saved: Model.JsonFromString(Saved),
  preferences: Model.JsonFromString(Schema.NullOr(MemberPreferences)),
  createdAt: Model.DateTimeInsert,
  updatedAt: Model.DateTimeUpdate
}) {}

export const MemberUpdate = Schema.Struct({
  displayName: Schema.optional(Schema.String),
  email: Schema.optional(Schema.NullOr(Schema.String)),
  phone: Schema.optional(Schema.NullOr(Schema.String)),
  homeNeighborhood: Schema.optional(Schema.String),
  interests: Schema.optional(Schema.Array(Schema.String)),
  saved: Schema.optional(Saved),
  preferences: Schema.optional(Schema.NullOr(MemberPreferences))
})
export type MemberUpdate = typeof MemberUpdate.Type
