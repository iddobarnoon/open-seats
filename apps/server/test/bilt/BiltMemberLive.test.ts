import { describe, expect, it } from "vitest"
import { Effect, Layer, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { createServer } from "node:http"
import { once } from "node:events"
import { BiltMember } from "../../src/bilt/BiltMember.ts"
import { BiltMemberLive } from "../../src/bilt/BiltMemberLive.ts"
import { KeyValue } from "../../src/KeyValue.ts"
import { appConfigLayer } from "../http/fakes.ts"

const Rpc = Schema.fromJsonString(Schema.Struct({
  method: Schema.String, id: Schema.optional(Schema.Number),
  params: Schema.optional(Schema.Struct({ name: Schema.optional(Schema.String) }))
}))

describe("Bilt member connection", () => {
  it("consumes PKCE state once, refreshes, caches safe reads and disconnects", async () => {
    const calls: string[] = []
    const grants: string[] = []
    const vendor = createServer(async (req, res) => {
      if (req.method !== "POST") { res.writeHead(405).end(); return }
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const body = Buffer.concat(chunks).toString()
      res.setHeader("content-type", "application/json")
      if (req.url === "/token") {
        const grant = new URLSearchParams(body).get("grant_type") ?? ""
        grants.push(grant)
        res.end(JSON.stringify({ access_token: "fixture", refresh_token: "fixture-refresh", expires_in: grant === "refresh_token" ? 900 : 30 }))
        return
      }
      const rpc = Schema.decodeUnknownSync(Rpc)(body)
      if (rpc.id === undefined) { res.writeHead(202).end(); return }
      let result: unknown
      switch (rpc.method) {
        case "initialize":
          result = { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "fixture", version: "1" } }
          break
        case "tools/list":
          result = { tools: ["get_points_balance", "freeze_bilt_card"].map(name => ({ name, inputSchema: { type: "object" } })) }
          break
        case "tools/call":
          calls.push(rpc.params?.name ?? "")
          result = { content: [{ type: "text", text: '{"pointsBalance":3420}' }] }
          break
        default:
          res.writeHead(400).end()
          return
      }
      res.end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result }))
    })
    vendor.listen(0, "127.0.0.1")
    await once(vendor, "listening")
    try {
      const address = vendor.address()
      if (!address || typeof address === "string") throw new Error("Missing local test port")
      const origin = `http://127.0.0.1:${address.port}`
      const layer = BiltMemberLive.pipe(Layer.provide(Layer.mergeAll(KeyValue.layerMemory, FetchHttpClient.layer,
        appConfigLayer({ BILT_TOKEN_ENDPOINT: origin + "/token", BILT_MCP_URL: origin + "/mcp" }))))
      await Effect.runPromise(Effect.gen(function*() {
        const bilt = yield* BiltMember
        expect((yield* bilt.connection).connected).toBe(false)
        const url = new URL((yield* bilt.beginSignIn).authorizationUrl)
        expect(url.searchParams.get("code_challenge_method")).toBe("S256")
        const callback = { code: "fixture", state: url.searchParams.get("state") ?? "" }
        expect((yield* bilt.completeSignIn(callback)).connected).toBe(true)
        expect((yield* Effect.flip(bilt.completeSignIn(callback)))._tag).toBe("BiltAuthError")
        expect((yield* bilt.profile()).pointsBalance).toBe(3420)
        expect((yield* bilt.profile()).pointsBalance).toBe(3420)
        expect((yield* Effect.flip(bilt.callTool("freeze_bilt_card")))._tag).toBe("BiltMcpError")
        expect((yield* bilt.disconnect).connected).toBe(false)
        expect((yield* Effect.flip(bilt.profile()))._tag).toBe("BiltNotConnected")
      }).pipe(Effect.provide(layer)))
      expect(grants).toEqual(["authorization_code", "refresh_token"])
      expect(calls).toEqual(["get_points_balance"])
    } finally {
      vendor.closeAllConnections()
      await new Promise<void>(resolve => vendor.close(() => resolve()))
    }
  })
})
