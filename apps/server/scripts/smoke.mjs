// Starts the built app with an empty local database and no vendor credentials.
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
