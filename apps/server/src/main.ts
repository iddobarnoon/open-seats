import { NodeRuntime } from "@effect/platform-node"
import { Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { AppConfig } from "./AppConfig.ts"
import { Claude } from "./Claude.ts"
import { ConciergeLive } from "./agent/ConciergeLive.ts"
import { IntentParserLive } from "./agent/IntentParserLive.ts"
import { BiltCheckoutLive } from "./bilt/BiltCheckoutLive.ts"
import { BiltMemberLive } from "./bilt/BiltMemberLive.ts"
import { BookerLive } from "./booker/BookerLive.ts"
import { BackgroundLive } from "./core/Background.ts"
import { MarketplaceLive } from "./core/MarketplaceLive.ts"
import { ActivityFeedSql } from "./db/ActivityFeedSql.ts"
import { KeyValueSql } from "./db/KeyValueSql.ts"
import { SqlLive } from "./db/Sql.ts"
import { ServerLive } from "./http/HttpLive.ts"
import { ScoutSourcesLive } from "./scout/ScoutSourcesLive.ts"
import { StringWebAccessLive } from "./string/StringWebAccess.ts"

// The production command serves both the app and OAuth callback from the same port.
if (process.argv.includes("--serve-web")) process.env.WEB_ORIGIN ??= `http://localhost:${process.env.PORT || 45454}`

const integrations = Layer.mergeAll(BiltMemberLive, BiltCheckoutLive, IntentParserLive, BookerLive, ScoutSourcesLive)
const app = Layer.merge(ServerLive, BackgroundLive).pipe(
  Layer.provide(ConciergeLive),
  Layer.provide(MarketplaceLive),
  Layer.provide(integrations),
  Layer.provide(Layer.mergeAll(Claude.layer, StringWebAccessLive, ActivityFeedSql, KeyValueSql, FetchHttpClient.layer)),
  Layer.provide(SqlLive),
  Layer.provide(AppConfig.layer)
)

NodeRuntime.runMain(Layer.launch(app))
