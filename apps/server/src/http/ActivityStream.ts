import { Activity } from "@open-seats/domain"
import { Effect, Schema, Stream } from "effect"
import { Sse } from "effect/encoding"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { ActivityFeed } from "../ActivityFeed.ts"

export const activityEventName = "activity"

export const keepAliveInterval = "15 seconds"

const encodeActivity = Schema.encodeEffect(Schema.fromJsonString(Activity.json))

export const ActivityStreamRoute = HttpRouter.use(Effect.fn(function*(router) {
  const feed = yield* ActivityFeed

  const events = feed.stream.pipe(
    Stream.mapEffect((activity) =>
      encodeActivity(activity).pipe(
        Effect.map((data) => Sse.encoder.write({ _tag: "Event", event: activityEventName, id: activity.id, data })),
        Effect.orDie
      )
    )
  )
  const keepAlive = Stream.tick(keepAliveInterval).pipe(Stream.map(() => ": keep-alive\n\n"))

  const body = events.pipe(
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
          "x-accel-buffering": "no"
        }
      })
    )
  )
}))
