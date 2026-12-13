import * as StudioAutomationsId from "../app/api/partner/[studioId]/automations/[id]/route.ts"
import * as StudioAutomationsCatalog from "../app/api/partner/[studioId]/automations/catalog/route.ts"
import * as StudioAutomationsDraft from "../app/api/partner/[studioId]/automations/draft/route.ts"
import * as StudioAutomationsPreview from "../app/api/partner/[studioId]/automations/preview/route.ts"
import * as StudioAutomations from "../app/api/partner/[studioId]/automations/route.ts"
import * as StudioChat from "../app/api/partner/[studioId]/chat/route.ts"
import * as StudioDescribePattern from "../app/api/partner/[studioId]/describe-pattern/route.ts"
import * as StudioGuestsGuestCampaign from "../app/api/partner/[studioId]/guests/[guestId]/campaign/route.ts"
import * as StudioInsights from "../app/api/partner/[studioId]/insights/route.ts"
import * as StudioOpenSeats from "../app/api/partner/[studioId]/open-seats/route.ts"
import * as StudioPacksId from "../app/api/partner/[studioId]/packs/[id]/route.ts"
import * as StudioPacksQuote from "../app/api/partner/[studioId]/packs/quote/route.ts"
import * as StudioPacks from "../app/api/partner/[studioId]/packs/route.ts"
import * as StudioPreview from "../app/api/partner/[studioId]/preview/route.ts"
import * as StudioResults from "../app/api/partner/[studioId]/results/route.ts"
import * as Studio from "../app/api/partner/[studioId]/route.ts"
import * as StudioRuleSets from "../app/api/partner/[studioId]/rule-sets/route.ts"
import * as StudioRules from "../app/api/partner/[studioId]/rules/route.ts"
import * as StudioScheduleId from "../app/api/partner/[studioId]/schedule/[id]/route.ts"
import * as StudioSchedule from "../app/api/partner/[studioId]/schedule/route.ts"
import * as RecommendationsId from "../app/api/partner/recommendations/[id]/route.ts"
import * as Studios from "../app/api/partner/studios/route.ts"
import type { DatabaseSync } from "node:sqlite"
import { PARTNER_TABLES } from "../db/ddl.ts"
import { seedStudios } from "../db/seed.ts"
import { bindDatabase } from "./database.ts"
import { services } from "./services.ts"
import type { PartnerHandler, PartnerServices } from "./api.d.ts"

export function createPartnerTables(sqlite: DatabaseSync, inventory: string) {
  sqlite.exec(PARTNER_TABLES)
  sqlite.exec(inventory)
  seedStudios(sqlite)
}

type Params = { studioId: string; id: string; guestId: string }
type Route = (req: Request, ctx: { params: Promise<Params> }) => Promise<Response>
type Methods = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", Route>>

// Fixed routes win over ids (e.g. automations/catalog).
const routes = new Map<string, Methods>([
  [":studio/automations/:id", StudioAutomationsId],
  [":studio/automations/catalog", StudioAutomationsCatalog],
  [":studio/automations/draft", StudioAutomationsDraft],
  [":studio/automations/preview", StudioAutomationsPreview],
  [":studio/automations", StudioAutomations],
  [":studio/chat", StudioChat],
  [":studio/describe-pattern", StudioDescribePattern],
  [":studio/guests/:guest/campaign", StudioGuestsGuestCampaign],
  [":studio/insights", StudioInsights],
  [":studio/open-seats", StudioOpenSeats],
  [":studio/packs/:id", StudioPacksId],
  [":studio/packs/quote", StudioPacksQuote],
  [":studio/packs", StudioPacks],
  [":studio/preview", StudioPreview],
  [":studio/results", StudioResults],
  [":studio", Studio],
  [":studio/rule-sets", StudioRuleSets],
  [":studio/rules", StudioRules],
  [":studio/schedule/:id", StudioScheduleId],
  [":studio/schedule", StudioSchedule],
  ["recommendations/:id", RecommendationsId],
  ["studios", Studios],
])

const fail = (status: number, error: string) => Response.json({ error }, { status })

export function partnerHandler(sqlite: DatabaseSync, providers: PartnerServices = {}): PartnerHandler {
  const withDatabase = bindDatabase(sqlite)
  const studio = sqlite.prepare("SELECT id FROM studio WHERE id = ?")
  return async (req) => {
    const path = new URL(req.url).pathname.slice("/api/partner/".length).replace(/\/$/, "")
    const [studioId, area, key, action] = path.split("/")
    if (!studioId || !/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path)) return fail(404, "Unknown route")
    let route = routes.get(path)
    if (!route) {
      if (studioId !== "recommendations" && !studio.get(studioId)) return fail(404, "Unknown studio")
      const parts = path.split("/")
      if (studioId === "recommendations" && parts.length === 2) route = routes.get("recommendations/:id")
      else {
        parts[0] = ":studio"
        route = routes.get(parts.join("/"))
        if (!route && key) {
          parts[2] = area === "guests" && action === "campaign" ? ":guest" : ":id"
          route = routes.get(parts.join("/"))
        }
      }
    }
    if (!route) return fail(404, "Unknown route")
    const method = req.method
    const handle = method === "GET" || method === "POST" || method === "PATCH" || method === "DELETE" ? route[method] : undefined
    if (!handle) return fail(405, "Method not allowed")
    const params = Promise.resolve({ studioId, id: studioId === "recommendations" ? area : key, guestId: key })
    return services.run(providers, () => withDatabase(() => handle(req, { params })))
  }
}
