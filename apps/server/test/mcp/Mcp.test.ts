import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestApp, serverOrigin } from "../http/harness.ts"
import { potteryId } from "../http/fakes.ts"

it.live("connects an MCP client, searches seats and returns a checkout link for a hold", () =>
  Effect.gen(function*() {
    const app = yield* TestApp
    const client = new Client({ name: "test-assistant", version: "1" })
    yield* Effect.acquireRelease(
      Effect.promise(() => client.connect(new StreamableHTTPClientTransport(new URL("/mcp", serverOrigin), { fetch: app.fetch }))),
      () => Effect.promise(() => client.close())
    )
    const tools = yield* Effect.promise(() => client.listTools())
    expect(tools.tools.map(t => t.name)).toEqual(expect.arrayContaining(["search_open_seats", "hold_seat", "get_order", "create_watch"]))
    const results = yield* Effect.promise(() => client.callTool({ name: "search_open_seats", arguments: {} }))
    expect(JSON.stringify(results.content)).toContain(potteryId)
    const held = yield* Effect.promise(() => client.callTool({ name: "hold_seat", arguments: { listingId: potteryId, quantity: 1 } }))
    expect(held.isError).not.toBe(true)
    expect(JSON.stringify(held.content)).toContain("/pay/")
    expect(app.world.marketplace.holds).toHaveLength(1)
  }).pipe(Effect.scoped, Effect.provide(TestApp.layer())))
