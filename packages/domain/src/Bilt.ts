import { Schema } from "effect"

export const BiltConnection = Schema.Struct({
  connected: Schema.Boolean,
  accessTokenExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  refreshTokenExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  toolCount: Schema.NullOr(Schema.Int)
})
export type BiltConnection = typeof BiltConnection.Type

export const BiltProfile = Schema.Struct({
  displayName: Schema.NullOr(Schema.String),
  pointsBalance: Schema.NullOr(Schema.Int),
  statusTier: Schema.NullOr(Schema.String),
  biltCashCents: Schema.NullOr(Schema.Int),
  homeNeighborhood: Schema.NullOr(Schema.String),
  homeCity: Schema.NullOr(Schema.String),
  fetchedAt: Schema.DateTimeUtcFromString
})
export type BiltProfile = typeof BiltProfile.Type

export const BiltTool = Schema.Struct({
  name: Schema.String,
  description: Schema.NullOr(Schema.String),
  mutates: Schema.Boolean
})
export type BiltTool = typeof BiltTool.Type
