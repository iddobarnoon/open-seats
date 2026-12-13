import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const listener = createServer().listen(0, "127.0.0.1")
await once(listener, "listening")
const port = listener.address().port
await new Promise(resolve => listener.close(resolve))
const origin = `http://127.0.0.1:${port}`
const dataDir = await mkdtemp(join(tmpdir(), "open-seats-"))
const server = spawn(process.execPath, ["--import=tsx", "src/main.ts", "--serve-web"], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  stdio: "inherit",
  env: {
    ...process.env, PORT: String(port), DATA_DIR: dataDir, WEB_ORIGIN: origin,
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
  console.log("Built site served, API reachable, seat held and cancelled, inventory restored.")
} finally {
  if (server.exitCode === null) server.kill()
  await exit
  await rm(dataDir, { recursive: true, force: true, maxRetries: 4 })
}
