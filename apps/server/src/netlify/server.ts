import { getStore } from "@netlify/blobs"
import { onShutdown, type Context } from "@netlify/server"
import { Layer } from "effect"
import { HttpRouter } from "effect/http"
import { Services } from "../Services.ts"
import { BackgroundLive } from "../core/Background.ts"
import { AppRoutes } from "../http/HttpLive.ts"
import { PartnerRoutes } from "../http/PartnerRoutes.ts"
import { restore } from "./Snapshot.ts"

async function start(origin: string, key: string) {
  const store = getStore({ name: "open-seats", consistency: "strong" })
  const db = await restore({
    async load() {
      const item = await store.getWithMetadata(key, { type: "arrayBuffer" })
      if (!item) return null
      if (!item.etag) throw new Error("Missing database revision")
      return { data: item.data, etag: item.etag }
    },
    async save(bytes, previous) {
      const result = await store.set(key, bytes, previous ? { onlyIfMatch: previous } : { onlyIfNew: true })
      if (!result.modified || !result.etag) throw new Error("Could not checkpoint the current database revision")
      return result.etag
    }
  })
  process.env.DATA_DIR = db.dir
  process.env.WEB_ORIGIN = origin
  process.env.BOOKER_MODE = "dry-run"
  process.env.SCAN_INTERVAL_MINUTES = "0"
  const app = HttpRouter.toWebHandler(
    Layer.mergeAll(AppRoutes, PartnerRoutes, BackgroundLive).pipe(Layer.provide(Services)),
    { disableLogger: true }
  )
  await app.ready()
  await db.flush()
  // Background hold expiry and watch matches can write without an HTTP mutation.
  const timer = setInterval(() => { void db.flush().catch(() => console.error("Database checkpoint failed")) }, 15000)
  timer.unref()
  return {
    async handle(request: Request) {
      const response = await app.handler(request)
      if (request.method !== "GET" || new URL(request.url).pathname.startsWith("/api/partner/")) await db.flush()
      return response
    },
    async close() {
      clearInterval(timer)
      await app.dispose()
      await db.close()
    }
  }
}

let active: ReturnType<typeof start> | undefined
onShutdown(async ({ drained }) => {
  await drained
  if (active) await (await active).close()
})

export default async function serve(request: Request, context: Context) {
  const { origin, pathname } = new URL(request.url)
  // Netlify routes a stable project URL and a deploy-specific hostname to the same instance.
  // Its internal Request URL can use the latter even when the visitor opened the former.
  const site = context.site.name ? "https://" + context.site.name + ".netlify.app" : origin
  const permalink = context.site.name ? "https://" + context.deploy.id + "--" + context.site.name + ".netlify.app" : origin
  const production = context.deploy.context === "production"
  const canonical = production ? site : permalink
  const caller = request.headers.get("origin")
  if (caller && caller !== canonical && caller !== permalink) return new Response(null, { status: 403 })
  // This private demo has a single shared member. Never attach personal Bilt credentials.
  if (pathname === "/callback" || pathname.startsWith("/api/bilt/")) {
    return Response.json({ error: "Bilt member sign-in is available in the local app only." }, { status: 403 })
  }
  try {
    // Draft deploys must not touch the live demo even when using the production build context.
    const key = production ? "production.sqlite.gz" : "previews/" + context.deploy.id + ".sqlite.gz"
    active ??= start(canonical, key).catch(error => { active = undefined; throw error })
    return await (await active).handle(request)
  } catch (error) {
    console.error("Open Seats request failed", error instanceof Error ? error.name : "unknown")
    return Response.json({ error: "The demo could not verify its saved state. Refresh before trying again." }, { status: 503 })
  }
}
