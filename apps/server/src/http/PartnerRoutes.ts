import { ActivityFeed } from "../ActivityFeed.ts"
import { partnerHandler } from "@open-seats/partner/server"
import { DateTime, Effect, Schema } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Claude } from "../Claude.ts"
import { StringWebAccess } from "../string/StringWebAccess.ts"
import { AppConfig } from "../AppConfig.ts"
import { Marketplace } from "../core/Marketplace.ts"
import { openPartnerDatabase } from "../partner/Inventory.ts"
import { onboard } from "../partner/Onboard.ts"

export const PartnerRoutes = HttpRouter.use(Effect.fn("Partner.routes")(function*(router) {
  const market = yield* Marketplace
  const feed = yield* ActivityFeed
  const config = yield* AppConfig
  const db = yield* Effect.acquireRelease(
    Effect.sync(() => openPartnerDatabase(config.dataDir)),
    db => Effect.sync(() => db.close())
  )
  const claude = yield* Claude
  const web = yield* StringWebAccess
  const dispatch = partnerHandler(db, {
    ...(claude.configured ? { claude: {
      model: claude.model,
      use: run => Effect.runPromise(claude.use(run))
    } } : {}),
    ...(web.configured ? { search: async (query, location, searchCount) =>
      (await Effect.runPromise(web.search(query, { location, searchCount }))).results } : {})
  })
  const handle = Effect.fn("Partner.request")(function*(request: HttpServerRequest.HttpServerRequest) {
    const req = yield* HttpServerRequest.toWeb(request)
    const path = new URL(req.url).pathname
    const now = yield* DateTime.now
    const response = yield* Effect.tryPromise(async () => {
      if (path === "/api/partner/onboard" && req.method === "POST") return onboard(db, await req.json(), now)
      if (req.body && req.method !== "DELETE" && !path.endsWith("/campaign")) {
        const body: unknown = await req.clone().json()
        if (!Schema.is(Schema.Record(Schema.String, Schema.Json))(body)) {
          return Response.json({ error: "Expected a JSON object." }, { status: 400 })
        }
      }
      return dispatch(req)
    }).pipe(Effect.catch(error => {
      if (error.cause instanceof SyntaxError) return Effect.succeed(Response.json({ error: "Invalid JSON" }, { status: 400 }))
      return Effect.logError("Partner request failed", error.cause).pipe(
        Effect.as(Response.json({ error: "Could not complete this request." }, { status: 500 })))
    }))
    const changedInventory = path.endsWith("/onboard") || path.includes("/recommendations/") ||
      path.includes("/schedule") || (req.method === "PATCH" && path.endsWith("/open-seats")) || path.endsWith("/rule-sets")
    if (response.ok && req.method !== "GET" && changedInventory) {
      yield* feed.publish({ kind: "listing", message: "Partner inventory updated." })
      yield* market.runMatcher
    }
    return HttpServerResponse.fromWeb(response)
  })
  yield* router.add("*", "/api/partner/*", handle)
}))
