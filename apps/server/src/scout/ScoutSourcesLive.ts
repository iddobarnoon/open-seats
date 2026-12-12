import { Effect, Layer } from "effect"
import { ScanError } from "@open-seats/domain"
import { StringWebAccess } from "../string/StringWebAccess.ts"
import { ScoutSources } from "./ScoutSources.ts"
import { makeLumaSource } from "./sources/Luma.ts"
import { makeEventbriteSource } from "./sources/Eventbrite.ts"

export const ScoutSourcesLive = Layer.effect(ScoutSources, Effect.gen(function*() {
  const web = yield* StringWebAccess
  const sources = [makeLumaSource(web), makeEventbriteSource(web)]
  return ScoutSources.of({
    sources: sources.map(source => source.descriptor),
    scout: Effect.fn("ScoutSources.scout")(function*(name, options) {
      const source = sources.find(item => item.descriptor.name === name)
      if (!source) return yield* new ScanError({ source: name, message: "This scout source is unknown." })
      if (options.limit <= 0 || options.horizonHours <= 0) return []
      return yield* source.scan(options)
    })
  })
}))
