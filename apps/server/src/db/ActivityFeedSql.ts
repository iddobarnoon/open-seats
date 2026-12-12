import { DateTime, Effect, Layer, PubSub, Schema, Stream } from "effect"
import { SqlClient, SqlModel, SqlSchema } from "effect/sql"
import { Activity, type ActivityInput, ActivityId } from "@open-seats/domain"
import { ActivityFeed } from "../ActivityFeed.ts"

const defaultRecentLimit = 50
const maxRecentLimit = 500

/**
 * `ActivityFeed` stored in the `activities` table and broadcast through a
 * PubSub. `publish` never fails: if the row cannot be written the entry is
 * still broadcast to live subscribers and the failure is logged.
 */
export const ActivityFeedSql: Layer.Layer<ActivityFeed, never, SqlClient.SqlClient> = Layer.effect(
  ActivityFeed,
  Effect.gen(function*() {
    const sql = yield* SqlClient.SqlClient
    const pubsub = yield* PubSub.unbounded<Activity>()
    yield* Effect.addFinalizer(() => PubSub.shutdown(pubsub))

    const repo = yield* SqlModel.makeRepository(Activity, {
      tableName: "activities",
      spanPrefix: "ActivityFeed",
      idColumn: "id"
    })

    // rowid is the insertion order, which stays stable for entries published
    // within the same millisecond.
    const selectRecent = SqlSchema.findAll({
      Request: Schema.Int,
      Result: Activity,
      execute: (limit) => sql`SELECT * FROM activities ORDER BY rowid DESC LIMIT ${limit}`
    })

    const publish = Effect.fn("ActivityFeed.publish")(function*(input: ActivityInput) {
      const fields = {
        memberId: input.memberId ?? null,
        kind: input.kind,
        message: input.message,
        orderId: input.orderId ?? null,
        listingId: input.listingId ?? null,
        watchId: input.watchId ?? null,
        data: input.data ?? null
      }
      const activity = yield* Activity.insert.makeEffect(fields).pipe(
        Effect.flatMap(repo.insert),
        Effect.catchCause((cause) =>
          Effect.gen(function*() {
            yield* Effect.logWarning("ActivityFeed: could not store an activity", cause)
            return new Activity({
              ...fields,
              id: ActivityId.make(crypto.randomUUID()),
              createdAt: yield* DateTime.now
            })
          })
        )
      )
      yield* PubSub.publish(pubsub, activity)
      return activity
    })

    const recent = Effect.fn("ActivityFeed.recent")(function*(options?: { readonly limit?: number }) {
      const requested = options?.limit ?? defaultRecentLimit
      const limit = Number.isFinite(requested)
        ? Math.min(maxRecentLimit, Math.max(1, Math.trunc(requested)))
        : defaultRecentLimit
      return yield* selectRecent(limit)
    }, Effect.orDie)

    return ActivityFeed.of({
      publish,
      recent,
      stream: Stream.fromPubSub(pubsub)
    })
  })
)
