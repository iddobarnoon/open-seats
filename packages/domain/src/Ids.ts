import { Schema } from "effect"

export const ListingId = Schema.String.pipe(Schema.brand("ListingId"))
export type ListingId = typeof ListingId.Type

export const MemberId = Schema.String.pipe(Schema.brand("MemberId"))
export type MemberId = typeof MemberId.Type

export const WatchId = Schema.String.pipe(Schema.brand("WatchId"))
export type WatchId = typeof WatchId.Type

export const OrderId = Schema.String.pipe(Schema.brand("OrderId"))
export type OrderId = typeof OrderId.Type

export const ActivityId = Schema.String.pipe(Schema.brand("ActivityId"))
export type ActivityId = typeof ActivityId.Type
