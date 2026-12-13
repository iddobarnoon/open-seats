import { Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { AppConfig } from "./AppConfig.ts"
import { Claude } from "./Claude.ts"
import { ConciergeLive } from "./agent/ConciergeLive.ts"
import { IntentParserLive } from "./agent/IntentParserLive.ts"
import { BiltCheckoutLive } from "./bilt/BiltCheckoutLive.ts"
import { BiltMemberLive } from "./bilt/BiltMemberLive.ts"
import { BookerLive } from "./booker/BookerLive.ts"
import { MarketplaceLive } from "./core/MarketplaceLive.ts"
import { ActivityFeedSql } from "./db/ActivityFeedSql.ts"
import { KeyValueSql } from "./db/KeyValueSql.ts"
import { SqlLive } from "./db/Sql.ts"
import { ScoutSourcesLive } from "./scout/ScoutSourcesLive.ts"
import { StringWebAccessLive } from "./string/StringWebAccess.ts"

const integrations = Layer.mergeAll(BiltMemberLive, BiltCheckoutLive, IntentParserLive, BookerLive, ScoutSourcesLive)

export const Services = ConciergeLive.pipe(
  Layer.provideMerge(MarketplaceLive),
  Layer.provideMerge(integrations),
  Layer.provideMerge(Layer.mergeAll(Claude.layer, StringWebAccessLive, ActivityFeedSql, KeyValueSql, FetchHttpClient.layer)),
  Layer.provideMerge(SqlLive),
  Layer.provideMerge(AppConfig.layer)
)
