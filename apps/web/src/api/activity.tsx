/**
 * The live activity feed, shared by every screen: the recent lines from the
 * typed API, then new ones as they arrive on the SSE stream. Each new line
 * also refreshes the cached data it is about, so the rest of the site moves.
 */
import { useQueryClient } from "@tanstack/react-query"
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react"
import { useApi } from "./context.tsx"
import { invalidateFor } from "./queries.ts"
import type { Activity, StreamStatus } from "./types.ts"
import { toMillis } from "../lib/time.ts"

interface ActivityFeedState {
  /** Newest first. */
  readonly items: ReadonlyArray<Activity>
  readonly status: StreamStatus
  readonly loaded: boolean
}

const ActivityContext = createContext<ActivityFeedState>({ items: [], status: "connecting", loaded: false })

const MAX_ITEMS = 200

const merge = (current: ReadonlyArray<Activity>, incoming: ReadonlyArray<Activity>): ReadonlyArray<Activity> => {
  const seen = new Set(current.map((activity) => activity.id))
  const added = incoming.filter((activity) => !seen.has(activity.id))
  if (added.length === 0) return current
  return [...added, ...current].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)).slice(0, MAX_ITEMS)
}

export const ActivityProvider = ({ children }: { readonly children: ReactNode }) => {
  const api = useApi()
  const client = useQueryClient()
  const [items, setItems] = useState<ReadonlyArray<Activity>>([])
  const [status, setStatus] = useState<StreamStatus>("connecting")
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    const loadRecent = (): void => {
      api.activity.recent(60).then(
        (recent) => {
          if (!active) return
          setItems((current) => merge(current, recent))
          setLoaded(true)
        },
        () => {
          if (active) setLoaded(true)
        }
      )
    }
    loadRecent()
    const unsubscribe = api.activity.subscribe({
      onActivity: (activity) => {
        if (!active) return
        setItems((current) => merge(current, [activity]))
        invalidateFor(client, activity)
      },
      onStatus: (next) => {
        if (!active) return
        setStatus((previous) => {
          // Lines may have been missed while the stream was down.
          if (previous === "reconnecting" && next === "live") loadRecent()
          return next
        })
      }
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [api, client])

  const value = useMemo(() => ({ items, status, loaded }), [items, status, loaded])
  return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>
}

export const useActivityFeed = (): ActivityFeedState => useContext(ActivityContext)
