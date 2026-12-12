import { Schema } from "effect"
import { Model } from "effect/schema"
import { MemberId } from "./Ids.ts"

/** The person using Open Seats. The demo runs with a single local member. */
export class Member extends Model.Class<Member>("Member")({
  id: Model.UuidV4Insert(MemberId),
  displayName: Schema.String,
  email: Schema.NullOr(Schema.String),
  phone: Schema.NullOr(Schema.String),
  homeNeighborhood: Schema.String,
  interests: Model.JsonFromString(Schema.Array(Schema.String)),
  createdAt: Model.DateTimeInsert,
  updatedAt: Model.DateTimeUpdate
}) {}

export const MemberUpdate = Schema.Struct({
  displayName: Schema.optional(Schema.String),
  email: Schema.optional(Schema.NullOr(Schema.String)),
  phone: Schema.optional(Schema.NullOr(Schema.String)),
  homeNeighborhood: Schema.optional(Schema.String),
  interests: Schema.optional(Schema.Array(Schema.String))
})
export type MemberUpdate = typeof MemberUpdate.Type
