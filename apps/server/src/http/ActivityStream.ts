import { Activity } from "@open-seats/domain"
import { Effect, Schema, Stream } from "effect"
import { Sse } from "effect/encoding"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { ActivityFeed } from "../ActivityFeed.ts"

/** The name of the server-sent event that carries one `Activity.json` entry. */
export const activityEventName = "activity"

/** How often a comment line is sent so proxies and browsers keep an idle connection open. */
export const keepAliveInterval = "15 seconds"

const encodeActivity = Schema.encodeEffect(Schema.fromJsonString(Activity.json))

/**
 * `GET /api/activity/stream`: the activity feed as server-sent events.
 *
 * Each entry arrives as `event: activity` with the `Activity.json` encoding as
 * `data` (and the activity id as the event id). A comment line is sent when the
 * stream opens, so the response headers reach the browser straight away, and
 * every 15 seconds after that. The feed subscription lives in the response
 * stream's scope, so it is released when the client disconnects.
 */
export const ActivityStreamRoute = HttpRouter.use(Effect.fn(function*(router) {
  const feed = yield* ActivityFeed

  const events = feed.stream.pipe(
    Stream.mapEffect((activity) =>
      encodeActivity(activity).pipe(
        Effect.map((data) => Sse.encoder.write({ _tag: "Event", event: activityEventName, id: activity.id, data })),
        // Activity entries are our own data: failing to encode one is a bug, not a client error.
        Effect.orDie
      )
    )
  )
  const keepAlive = Stream.tick(keepAliveInterval).pipe(Stream.map(() => ": keep-alive\n\n"))

  const body = events.pipe(
    // The stream ends when the feed does (server shutdown), not when the ticker would.
    Stream.merge(keepAlive, { haltStrategy: "left" }),
    Stream.encodeText
  )

  yield* router.add(
    "GET",
    "/api/activity/stream",
    Effect.sync(() =>
      HttpServerResponse.stream(body, {
        contentType: "text/event-stream",
        headers: {
          "cache-control": "no-cache",
          // Tells nginx-style proxies not to buffer the stream.
          "x-accel-buffering": "no"
        }
      })
    )
  )
}))
