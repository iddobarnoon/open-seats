/** The routes outside the `Api` definition: docs, the OAuth callback, screenshots and CORS. */
import { NodeFileSystem, NodePath } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { BiltRateLimited } from "@open-seats/domain"
import { Effect, FileSystem, Layer, Path, Schema } from "effect"
import { isLocalhostOrigin } from "../../src/http/HttpLive.ts"
import { isScreenshotName } from "../../src/http/Screenshots.ts"
import { jsonBody, TestApp } from "./harness.ts"

const withApp = Effect.provide(TestApp.layer())

describe("API documentation", () => {
  it.effect("GET /api/openapi.json describes the API", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/openapi.json")
      assert.strictEqual(response.status, 200)
      const document = yield* jsonBody(Schema.Struct({
        openapi: Schema.String,
        info: Schema.Struct({ title: Schema.String }),
        paths: Schema.Record(Schema.String, Schema.Unknown)
      }))(response)
      assert.strictEqual(document.info.title, "Open Seats API")
      for (
        const path of [
          "/api/health",
          "/api/listings/{id}",
          "/api/me",
          "/api/bilt/sign-in",
          "/api/watches/{id}/pause",
          "/api/orders/{id}/checkout",
          "/api/agent/chat",
          "/api/activity",
          "/api/merchant/scan"
        ]
      ) {
        assert.property(document.paths, path)
      }
    }).pipe(withApp))

  it.effect("GET /api/docs is the Scalar page", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/docs")
      assert.strictEqual(response.status, 200)
      assert.match(response.headers.get("content-type") ?? "", /text\/html/)
      assert.match(yield* Effect.promise(() => response.text()), /Open Seats API/)
    }).pipe(withApp))
})

describe("GET /callback", () => {
  const location = (response: Response) => new URL(response.headers.get("location") ?? "")

  it.effect("finishes the sign-in and sends the browser to the account page", () =>
    Effect.gen(function*() {
      const { request, world } = yield* TestApp
      const response = yield* request("/callback?code=the-code&state=the-state&session_state=xyz")
      assert.strictEqual(response.status, 302)
      assert.strictEqual(response.headers.get("location"), "http://localhost:5173/account?bilt=connected")
      assert.deepStrictEqual(world.bilt.signIns, [{ code: "the-code", state: "the-state" }])
      assert.strictEqual(world.bilt.connected, true)
      // The member had not picked a neighbourhood, so Bilt's is adopted.
      assert.strictEqual(world.marketplace.member.homeNeighborhood, "Williamsburg")
    }).pipe(withApp))

  it.effect("redirects to the web origin from the configuration", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/callback?code=the-code&state=the-state")
      assert.strictEqual(response.headers.get("location"), "http://localhost:4173/account?bilt=connected")
    }).pipe(Effect.provide(TestApp.layer({ env: { WEB_ORIGIN: "http://localhost:4173/" } }))))

  it.effect("still connects when the Bilt profile cannot be read", () =>
    Effect.gen(function*() {
      const { request, world } = yield* TestApp
      world.bilt.profile = Effect.fail(new BiltRateLimited({ retryAfterSeconds: 30 }))
      const response = yield* request("/callback?code=the-code&state=the-state")
      assert.strictEqual(response.headers.get("location"), "http://localhost:5173/account?bilt=connected")
      assert.strictEqual(world.marketplace.member.homeNeighborhood, "New York")
    }).pipe(withApp))

  it.effect("passes on the error Bilt sent, url-encoded", () =>
    Effect.gen(function*() {
      const { request, world } = yield* TestApp
      const response = yield* request(
        "/callback?error=access_denied&error_description=The%20member%20said%20no%20%26%20left"
      )
      assert.strictEqual(response.status, 302)
      const header = response.headers.get("location") ?? ""
      assert.isTrue(header.startsWith("http://localhost:5173/account?bilt=error&message="))
      // The message is one encoded value: its own `&` must not start a new parameter.
      assert.notInclude(header.slice(header.indexOf("message=")), "&")
      const url = location(response)
      assert.strictEqual(url.searchParams.get("bilt"), "error")
      assert.match(url.searchParams.get("message") ?? "", /The member said no & left/)
      assert.deepStrictEqual(world.bilt.signIns, [])
    }).pipe(withApp))

  it.effect("reports a missing code", () =>
    Effect.gen(function*() {
      const { request, world } = yield* TestApp
      const url = location(yield* request("/callback?state=the-state"))
      assert.strictEqual(`${url.origin}${url.pathname}`, "http://localhost:5173/account")
      assert.strictEqual(url.searchParams.get("bilt"), "error")
      assert.match(url.searchParams.get("message") ?? "", /does not have a code/)
      assert.deepStrictEqual(world.bilt.signIns, [])
    }).pipe(withApp))

  it.effect("reports a code Bilt rejects", () =>
    Effect.gen(function*() {
      const { request, world } = yield* TestApp
      const response = yield* request("/callback?code=bad-code&state=the-state")
      assert.strictEqual(response.status, 302)
      const url = location(response)
      assert.strictEqual(url.searchParams.get("bilt"), "error")
      assert.strictEqual(url.searchParams.get("message"), "Bilt did not accept the sign-in code.")
      assert.strictEqual(world.bilt.connected, false)
    }).pipe(withApp))

  it.effect("reports parameters it cannot read", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const url = location(yield* request("/callback?code=a&code=b&state=s"))
      assert.strictEqual(url.searchParams.get("bilt"), "error")
    }).pipe(withApp))
})

describe("GET /api/files/screenshots/:name", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

  /** A server whose data folder has one screenshot, plus files that must never be served. */
  const ScreenshotApp = Layer.unwrap(Effect.gen(function*() {
    const fileSystem = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dataDir = yield* fileSystem.makeTempDirectoryScoped({ prefix: "open-seats-test-" })
    const screenshots = path.join(dataDir, "screenshots")
    yield* fileSystem.makeDirectory(path.join(screenshots, "nested.png"), { recursive: true })
    yield* fileSystem.writeFile(path.join(screenshots, "ord-1.png"), png)
    yield* fileSystem.writeFileString(path.join(screenshots, "notes.txt"), "not a screenshot")
    yield* fileSystem.writeFile(path.join(dataDir, "secret.png"), png)
    yield* fileSystem.writeFileString(path.join(dataDir, "open-seats.db"), "the database")
    return TestApp.layer({ env: { DATA_DIR: dataDir } })
  })).pipe(Layer.provide([NodeFileSystem.layer, NodePath.layer]))

  const withScreenshots = Effect.provide(ScreenshotApp)

  it.effect("serves a screenshot as image/png", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/files/screenshots/ord-1.png")
      assert.strictEqual(response.status, 200)
      assert.strictEqual(response.headers.get("content-type"), "image/png")
      const bytes = new Uint8Array(yield* Effect.promise(() => response.arrayBuffer()))
      assert.deepStrictEqual(Array.from(bytes), Array.from(png))
    }).pipe(withScreenshots))

  it.effect("answers 404 for a screenshot that does not exist", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      assert.strictEqual((yield* request("/api/files/screenshots/ord-2.png")).status, 404)
      // A folder is not a screenshot, whatever it is called.
      assert.strictEqual((yield* request("/api/files/screenshots/nested.png")).status, 404)
    }).pipe(withScreenshots))

  it.effect("refuses anything that is not a plain .png file name", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const refused = [
        // Up and out of the screenshots folder, with the separator spelled every way a client can.
        "..%2Fsecret.png",
        "..%5Csecret.png",
        "%2E%2E%2Fsecret.png",
        "..%2F..%2Fsecret.png",
        "x%2F..%2F..%2Fsecret.png",
        "..%2Fopen-seats.db",
        // In the folder, but not a PNG.
        "notes.txt",
        "ord-1.png%00.txt",
        ".png",
        "..png"
      ]
      for (const name of refused) {
        const response = yield* request(`/api/files/screenshots/${name}`)
        assert.strictEqual(response.status, 400, name)
        assert.notMatch(yield* Effect.promise(() => response.text()), /database|PNG/, name)
      }
      // With a real slash the path is not this route at all.
      for (const path of ["/api/files/screenshots/../secret.png", "/api/files/screenshots/nested.png/x.png"]) {
        assert.strictEqual((yield* request(path)).status, 404, path)
      }
    }).pipe(withScreenshots))

  it("isScreenshotName accepts only plain .png file names", () => {
    for (const name of ["ord-1.png", "a b (2).PNG", "3f2c9a7e-1b.2026-12-12T15-00-00.png"]) {
      assert.isTrue(isScreenshotName(name), name)
    }
    for (
      const name of [
        "",
        ".png",
        "..png",
        "a..png",
        "../a.png",
        "a/b.png",
        "a\\b.png",
        "C:a.png",
        "a.png:stream.png",
        "a.png\0",
        "a.jpg",
        "a.png.exe",
        "png"
      ]
    ) {
      assert.isFalse(isScreenshotName(name), name)
    }
  })
})

describe("CORS", () => {
  const allowOrigin = (response: Response) => response.headers.get("access-control-allow-origin")

  it.effect("allows the web app's origin and any localhost port on /api", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      for (const origin of ["http://localhost:5173", "http://localhost:4173", "http://localhost"]) {
        const response = yield* request("/api/health", { headers: { origin } })
        assert.strictEqual(response.status, 200)
        assert.strictEqual(allowOrigin(response), origin)
      }
    }).pipe(withApp))

  it.effect("allows a web origin that is not localhost when it is the configured one", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/health", { headers: { origin: "https://seats.example" } })
      assert.strictEqual(allowOrigin(response), "https://seats.example")
    }).pipe(Effect.provide(TestApp.layer({ env: { WEB_ORIGIN: "https://seats.example" } }))))

  it.effect("does not allow other origins", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      for (
        const origin of [
          "https://evil.example",
          "http://localhost.evil.example",
          "http://localhost:5173.evil.example",
          "https://localhost:5173",
          "http://127.0.0.1:5173"
        ]
      ) {
        const response = yield* request("/api/health", { headers: { origin } })
        assert.isNull(allowOrigin(response), origin)
      }
    }).pipe(withApp))

  it.effect("rejects a cross-origin write before the handler runs", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const blocked = yield* request("/api/bilt/disconnect", { method: "POST", headers: { origin: "https://example.org" } })
      assert.strictEqual(blocked.status, 403)
      const host = yield* request("/api/me", { headers: { host: "example.org" } })
      assert.strictEqual(host.status, 403)
    }).pipe(withApp))

  it.effect("answers the preflight for a JSON POST", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/orders", {
        method: "OPTIONS",
        headers: {
          origin: "http://localhost:4173",
          "access-control-request-method": "POST",
          "access-control-request-headers": "content-type"
        }
      })
      assert.strictEqual(response.status, 204)
      assert.strictEqual(allowOrigin(response), "http://localhost:4173")
      assert.match(response.headers.get("access-control-allow-methods") ?? "", /POST/)
      assert.match(response.headers.get("access-control-allow-methods") ?? "", /PATCH/)
      assert.match(response.headers.get("access-control-allow-methods") ?? "", /DELETE/)
      assert.match(response.headers.get("access-control-allow-headers") ?? "", /content-type/i)
    }).pipe(withApp))

  it.effect("applies to error responses too, so the web app can read them", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/api/listings/nope", { headers: { origin: "http://localhost:5173" } })
      assert.strictEqual(response.status, 404)
      assert.strictEqual(allowOrigin(response), "http://localhost:5173")
    }).pipe(withApp))

  it.effect("is only for /api", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      const response = yield* request("/callback?state=s", { headers: { origin: "http://localhost:5173" } })
      assert.isNull(allowOrigin(response))
    }).pipe(withApp))

  it("isLocalhostOrigin", () => {
    assert.isTrue(isLocalhostOrigin("http://localhost:5173"))
    assert.isTrue(isLocalhostOrigin("http://localhost"))
    assert.isFalse(isLocalhostOrigin("https://localhost:5173"))
    assert.isFalse(isLocalhostOrigin("http://localhost:5173/path"))
    assert.isFalse(isLocalhostOrigin("http://localhost:abc"))
    assert.isFalse(isLocalhostOrigin("http://localhost.evil.example"))
    assert.isFalse(isLocalhostOrigin("null"))
  })
})

describe("unknown paths", () => {
  it.effect("under /api, /mcp and /callback are 404s, never the website", () =>
    Effect.gen(function*() {
      const { request } = yield* TestApp
      for (const path of ["/api/nope", "/api", "/api/listings/a/b", "/callback/extra", "/mcp/extra"]) {
        assert.strictEqual((yield* request(path)).status, 404, path)
      }
      assert.strictEqual((yield* request("/api/nope", { method: "POST" })).status, 404)
    }).pipe(withApp))
})
