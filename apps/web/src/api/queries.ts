/** TanStack Query hooks over the typed client. Keys live here so invalidation stays in one place. */
import type { ListingId, OrderId } from "@open-seats/domain"
import { keepPreviousData, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { nowMs } from "../lib/clock.ts"
import { DEFAULT_TIME_ZONE, type When, whenWindow } from "../lib/time.ts"
import { useApi } from "./context.tsx"
import type { Activity, OrderView, PublicConfig } from "./types.ts"

export const keys = {
  config: ["config"] as const,
  me: ["me"] as const,
  listings: ["listings"] as const,
  listingsWhen: (when: When) => ["listings", when] as const,
  listing: (id: ListingId) => ["listing", id] as const,
  orders: ["orders"] as const,
  order: (id: OrderId) => ["order", id] as const,
  watches: ["watches"] as const,
  merchantListings: ["merchant", "listings"] as const,
  merchantSources: ["merchant", "sources"] as const
}

export const useConfig = () => {
  const api = useApi()
  return useQuery({ queryKey: keys.config, queryFn: () => api.system.config(), staleTime: 5 * 60_000 })
}

/** The member's time zone, as the server reports it. */
export const useTimeZone = (): string => useConfig().data?.timeZone ?? DEFAULT_TIME_ZONE

export const useMe = () => {
  const api = useApi()
  return useQuery({ queryKey: keys.me, queryFn: () => api.me.get(), staleTime: 30_000 })
}

export const useListings = (when: When, timeZone: string) => {
  const api = useApi()
  return useQuery({
    queryKey: keys.listingsWhen(when),
    queryFn: () => {
      const window = whenWindow(when, nowMs(), timeZone)
      return api.listings.list({
        startsAfter: window.startsAfter,
        ...(window.startsBefore === null ? {} : { startsBefore: window.startsBefore }),
        limit: 200
      })
    },
    placeholderData: keepPreviousData,
    refetchInterval: 60_000
  })
}

export const useListing = (id: ListingId) => {
  const api = useApi()
  return useQuery({ queryKey: keys.listing(id), queryFn: () => api.listings.get(id), refetchInterval: 30_000 })
}

export const useOrders = () => {
  const api = useApi()
  return useQuery({ queryKey: keys.orders, queryFn: () => api.orders.list() })
}

/** How often to re-read an order: fast while the agent is booking, slow while a hold is ticking down. */
const orderPollMs = (view: OrderView | undefined): number | false => {
  if (view === undefined) return false
  switch (view.order.status) {
    case "paid":
    case "booking":
      return 2000
    case "held":
    case "checkout_open":
      return 8000
    default:
      return false
  }
}

export const useOrder = (id: OrderId) => {
  const api = useApi()
  return useQuery({
    queryKey: keys.order(id),
    queryFn: () => api.orders.get(id),
    refetchInterval: (query) => orderPollMs(query.state.data),
    retry: (count, error) => count < 2 && !(error instanceof Error && error.name === "ApiError")
  })
}

export const useWatches = () => {
  const api = useApi()
  return useQuery({ queryKey: keys.watches, queryFn: () => api.watches.list() })
}

export const useMerchantListings = () => {
  const api = useApi()
  return useQuery({ queryKey: keys.merchantListings, queryFn: () => api.merchant.listings() })
}

export const useSources = () => {
  const api = useApi()
  return useQuery({ queryKey: keys.merchantSources, queryFn: () => api.merchant.sources() })
}

/** Put a fresh order into the cache (after hold / checkout / confirm / cancel) and refresh what depends on it. */
export const useOrderCache = () => {
  const client = useQueryClient()
  return (view: OrderView): void => {
    client.setQueryData(keys.order(view.order.id), view)
    void client.invalidateQueries({ queryKey: keys.orders })
    void client.invalidateQueries({ queryKey: keys.listings })
    void client.invalidateQueries({ queryKey: keys.listing(view.listing.id) })
  }
}

/** What a line in the activity feed means for cached data. */
export const invalidateFor = (client: QueryClient, activity: Activity): void => {
  const invalidate = (queryKey: ReadonlyArray<unknown>): void => {
    void client.invalidateQueries({ queryKey })
  }
  switch (activity.kind) {
    case "scan":
    case "listing":
      invalidate(keys.listings)
      invalidate(["merchant"])
      break
    case "watch":
    case "match":
      invalidate(keys.watches)
      break
    case "hold":
      invalidate(keys.watches)
      invalidate(keys.orders)
      invalidate(keys.listings)
      invalidate(["merchant"])
      break
    case "checkout":
    case "payment":
    case "booking":
    case "error":
      invalidate(keys.orders)
      if (activity.orderId !== null) invalidate(keys.order(activity.orderId))
      break
    case "bilt":
      invalidate(keys.me)
      break
    case "agent":
      break
  }
}

export type { PublicConfig }
