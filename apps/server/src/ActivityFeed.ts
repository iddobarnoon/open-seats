import { Context, DateTime, Effect, Layer, PubSub, Stream } from "effect"
import { Activity, type ActivityInput, ActivityId } from "@open-seats/domain"

export class ActivityFeed extends Context.Service<ActivityFeed, {
  publish(input: ActivityInput): Effect.Effect<Activity>
  recent(options?: { readonly limit?: number }): Effect.Effect<ReadonlyArray<Activity>>
  readonly stream: Stream.Stream<Activity>
}>()("open-seats/ActivityFeed") {
  static readonly layerMemory = Layer.effect(
    ActivityFeed,
    Effect.gen(function*() {
      const pubsub = yield* PubSub.unbounded<Activity>()
      yield* Effect.addFinalizer(() => PubSub.shutdown(pubsub))
      const entries: Array<Activity> = []
      return ActivityFeed.of({
        publish: (input) =>
          Effect.gen(function*() {
            const activity = new Activity({
              id: ActivityId.make(crypto.randomUUID()),
              memberId: input.memberId ?? null,
              kind: input.kind,
              message: input.message,
              orderId: input.orderId ?? null,
              listingId: input.listingId ?? null,
              watchId: input.watchId ?? null,
              data: input.data ?? null,
              createdAt: yield* DateTime.now
            })
            entries.push(activity)
            yield* PubSub.publish(pubsub, activity)
            return activity
          }),
        recent: (options) => Effect.sync(() => entries.slice(-(options?.limit ?? 50)).reverse()),
        stream: Stream.fromPubSub(pubsub)
      })
    })
  )
}
