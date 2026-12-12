import { Schema } from "effect"

/** Whether the member's Bilt account is linked through the Bilt Member MCP. */
export const BiltConnection = Schema.Struct({
  connected: Schema.Boolean,
  accessTokenExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  refreshTokenExpiresAt: Schema.NullOr(Schema.DateTimeUtcFromString),
  /** How many tools the Bilt MCP server listed at the last successful call. */
  toolCount: Schema.NullOr(Schema.Int)
})
export type BiltConnection = typeof BiltConnection.Type

/** A normalized read of the member's Bilt account, built from Bilt MCP tool results. */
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
  /** true for the tools that change the account (book, cancel, freeze...). */
  mutates: Schema.Boolean
})
export type BiltTool = typeof BiltTool.Type
