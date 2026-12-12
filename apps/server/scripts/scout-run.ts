import { NodeRuntime } from "@effect/platform-node"
import { DateTime, Effect, Layer } from "effect"
import { AppConfig } from "../src/AppConfig.ts"
import { ScoutSources } from "../src/scout/ScoutSources.ts"
import { ScoutSourcesLive } from "../src/scout/ScoutSourcesLive.ts"
import { StringWebAccessLive } from "../src/string/StringWebAccess.ts"

const name = process.argv[2]
const live = ScoutSourcesLive.pipe(Layer.provide(StringWebAccessLive), Layer.provide(AppConfig.layer))
NodeRuntime.runMain(Effect.gen(function*() {
  const scout = yield* ScoutSources
  if (!name) {
    yield* Effect.logInfo("Choose a source", scout.sources.map(source => source.name))
    return
  }
  const listings = yield* scout.scout(name, { horizonHours: 72, limit: 40 })
  console.table(listings.map(item => ({
    title: item.title, startsAt: DateTime.formatIso(item.startsAt), neighborhood: item.neighborhood,
    kind: item.bookingKind, category: item.category, listPriceCents: item.listPriceCents, seatsLeft: item.seatsLeft
  })))
  yield* Effect.logInfo(`${name}: ${listings.length} listings`)
}).pipe(Effect.provide(live)))
