import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { once } from "node:events"
import { mkdtemp, rm } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

async function reservePort() {
  const listener = createServer().listen(0, "127.0.0.1")
  await once(listener, "listening")
  return listener
}
const listener = await reservePort()
const connectorListener = await reservePort()
const port = listener.address().port
const connectorPort = connectorListener.address().port
const token = randomBytes(32).toString("base64url")
await Promise.all([listener, connectorListener].map(s => new Promise(resolve => s.close(resolve))))
const origin = `http://127.0.0.1:${port}`
const dataDir = await mkdtemp(join(tmpdir(), "open-seats-"))
const server = spawn(process.execPath, ["--import=tsx", "src/main.ts", "--serve-web"], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: "inherit",
  env: {
    ...process.env, AGENT_MCP_TOKEN: token, AGENT_MCP_PORT: String(connectorPort), PORT: String(port), DATA_DIR: dataDir, WEB_ORIGIN: origin,
    ANTHROPIC_API_KEY: "", STRING_API_KEY: "", BILT_CHECKOUT_CLIENT_SECRET: "",
    BILT_MEMBER_STORAGE_KEY: "", BOOKER_MODE: "dry-run", SCAN_INTERVAL_MINUTES: "0"
  }
})
const exit = once(server, "exit")
try {
  const deadline = Date.now() + 30000
  while (server.exitCode === null && Date.now() < deadline) {
    const health = await fetch(origin + "/api/health").catch(() => null)
    if (health?.ok) break
    await delay(100)
  }
  const html = await fetch(origin + "/")
  assert.equal(html.status, 200)
  assert.match(await html.text(), /id="root"/)
  const json = async (path, options) => {
    const res = await fetch(origin + path, options)
    assert.equal(res.ok, true, `${path} returned HTTP ${res.status}`)
    return res.json()
  }
  const post = (path, body, method = "POST") => json(path, {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body)
  })
  const setup = {
    requestId: crypto.randomUUID(), lat: 40.71, lng: -73.96, goals: ["fill-slow"],
    business: { name: "Smoke Studio", typeId: "pottery", neighborhood: "Williamsburg", address: "", bookingSystem: "Square" },
    rules: { floor: 0.7, releaseWindowHours: 4, maxSeatsPerSession: 4, maxPerBooking: 2, neverRelease: ["Holidays"] },
    release: { title: "Smoke pottery", startsAt: "2099-12-13T19:30", seats: 3, capacity: 8, price: 40 }
  }
  const receipt = await post("/api/partner/onboard", setup)
  assert.deepEqual(await post("/api/partner/onboard", setup), receipt)
  const partner = "/api/partner/" + receipt.studioId
  assert.equal((await fetch(origin + "/partner/reports?studio=" + receipt.studioId)).status, 200)
  assert.equal((await json(partner)).studio.name, "Smoke Studio")
  assert.equal((await json(partner + "/insights?view=reports")).totals.seatsPosted, 3)
  const inventory = partner + "/open-seats"
  const { plan } = await json(inventory)
  assert.equal(plan.rules.floorPoints, 2240)
  await post(inventory, { slots: [] }, "PATCH")
  assert.equal((await json("/api/listings/" + receipt.listingId)).status, "hidden")
  await post(inventory, { slots: plan.slots, rules: { releaseWindowHours: 24 } }, "PATCH")
  assert.equal((await json(inventory)).rules.releaseWindowHours, 24)
  assert.equal((await json("/api/listings/" + receipt.listingId)).status, "open")
  const added = await post(partner + "/schedule", {
    action: "add", title: "Smoke class", weeks: 1, dow: 2, hour: 12, capacity: 8, cashPrice: 25
  })
  await json(partner + "/schedule/" + added.id, { method: "DELETE" })
  assert.equal((await json(partner + "/schedule")).classes.length, 1)
  const demo = await post("/api/partner/onboard", {
    ...setup, requestId: crypto.randomUUID(), business: { ...setup.business, name: "Greenpoint Clay Studio" }
  })
  const reports = await json("/api/partner/" + demo.studioId + "/insights?view=reports")
  assert.equal(reports.includesDemoSales, true)
  assert.equal(reports.weekly.length, 6)
  assert.ok(reports.weekly.every(w => w.seats > 0 && w.usd > 0))
  assert.ok(reports.classes.every(c => c.fillPct > 0 && c.fillPct <= 100))
  assert.equal(reports.beforeAfter.title, setup.release.title)
  assert.ok(reports.beforeAfter.withPct > reports.beforeAfter.withoutPct)
  assert.equal(reports.totals.seatsSold, reports.totals.seats)
  assert.equal(Object.values(reports.tender).reduce((a, b) => a + b, 0), reports.totals.revenue)
  assert.equal((await json("/api/listings?q=Greenpoint%20Clay%20Studio")).length, 1)
  const kiln = await json("/api/partner/studio_kiln")
  const rec = kiln.recommendations.find(r => r.type === "fill" && r.status === "pending")
  if (rec) {
    const approved = await post("/api/partner/recommendations/" + rec.id, { action: "approve" })
    const live = await json("/api/listings/" + approved.listingId)
    assert.equal(live.pointsPrice, rec.payload.pointsPrice)
    assert.equal(live.seatsLeft, rec.payload.seats)
    assert.equal(live.status, "open")
  }
  const listings = await json("/api/listings")
  assert.ok(listings.length > 0, "seeded inventory")
  const listing = listings.find(item => item.seatsLeft > 0)
  assert.ok(listing, "available partner seat")
  const { order } = await json("/api/orders", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ listingId: listing.id, quantity: 1 })
  })
  assert.equal(order.status, "held")
  const cancelled = await json(`/api/orders/${order.id}/cancel`, { method: "POST" })
  assert.equal(cancelled.order.status, "cancelled")
  assert.equal((await json(`/api/listings/${listing.id}`)).seatsLeft, listing.seatsLeft)
  const connector = new URL(`http://127.0.0.1:${connectorPort}/mcp`)
  for (const method of ["GET", "POST", "DELETE"]) {
    const denied = await fetch(connector, { method })
    assert.equal(denied.status, 401)
    assert.equal(denied.headers.get("www-authenticate"), "Bearer")
  }
  const headers = { authorization: "Bearer " + token }
  assert.equal((await fetch(connector, { headers: { authorization: "Bearer invalid" } })).status, 401)
  assert.equal((await fetch(new URL("/api/orders", connector), { headers })).status, 404)

  const agent = new Client({ name: "external-assistant-smoke", version: "1" })
  const local = new Client({ name: "local-assistant-smoke", version: "1" })
  try {
    await local.connect(new StreamableHTTPClientTransport(new URL("/mcp", origin)))
    assert.ok((await local.listTools()).tools.some(tool => tool.name === "list_orders"))
    await agent.connect(new StreamableHTTPClientTransport(connector, { requestInit: { headers } }))
    assert.deepEqual((await agent.listTools()).tools.map(tool => tool.name).sort(),
      ["get_listing", "hold_seat", "search_open_seats"])
    await assert.rejects(agent.callTool({ name: "list_orders", arguments: {} }), /list_orders/i)
    const search = await agent.callTool({ name: "search_open_seats", arguments: { q: "Smoke pottery" } })
    const selected = search.structuredContent.listings.find(item => item.id === receipt.listingId)
    assert.ok(selected)
    const detail = await agent.callTool({ name: "get_listing", arguments: { id: selected.id } })
    assert.equal(detail.structuredContent.seatsLeft, 3)
    const held = await agent.callTool({ name: "hold_seat", arguments: { listingId: selected.id, quantity: 2 } })
    const { order: agentOrder, payUrl } = held.structuredContent
    assert.equal(agentOrder.quantity, 2)
    assert.equal(agentOrder.status, "held")
    assert.equal(payUrl, origin + "/pay/" + agentOrder.id)
    assert.match(await (await fetch(payUrl)).text(), /id="root"/)
    assert.equal((await json("/api/listings/" + selected.id)).seatsLeft, 1)
    assert.equal((await json("/api/orders/" + agentOrder.id)).order.amountCents, selected.openSeatsPriceCents * 2)
    await json("/api/orders/" + agentOrder.id + "/cancel", { method: "POST" })
    assert.equal((await json("/api/listings/" + selected.id)).seatsLeft, 3)
  } finally {
    await Promise.all([agent.close(), local.close()])
  }
  console.log("External connector authenticated, searched and held two seats, and returned the member checkout link.")
  console.log("Built site served, API reachable, seat held and cancelled, inventory restored.")
} finally {
  if (server.exitCode === null) server.kill()
  await exit
  await rm(dataDir, { recursive: true, force: true, maxRetries: 4 })
}
