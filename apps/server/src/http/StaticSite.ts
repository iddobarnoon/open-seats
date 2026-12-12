import { Effect, FileSystem, Path } from "effect"
import {
  HttpPlatform,
  HttpRouter,
  HttpServerRequest,
  HttpServerRespondable,
  HttpServerResponse,
  HttpStaticServer
} from "effect/http"
import * as NodePath from "node:path"
import { AppConfig, repoRoot } from "../AppConfig.ts"

/** Where `pnpm build` puts the website. */
export const webDistDir = NodePath.join(repoRoot, "apps", "web", "dist")

/** Paths that belong to the server itself and never fall back to the website. */
const reservedPrefixes = ["/api", "/mcp", "/callback"]

const isReserved = (pathname: string): boolean =>
  reservedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))

const pathnameOf = (url: string): string => {
  const end = url.search(/[?#]/)
  return end === -1 ? url : url.slice(0, end)
}

const notFound = HttpServerResponse.text("Not found", { status: 404 })

/**
 * Serves the built website from `/`.
 *
 * A `GET` that matches a file under `root` gets that file. Any other `GET`
 * outside `/api`, `/mcp` and `/callback` whose path has no file extension gets
 * `index.html`, so the single-page app can route it. The folder is looked at
 * on every request, so building the site while the server runs is enough.
 * Until it is built, `GET /` answers with a note saying how to get the site.
 */
export const staticSiteRoute = (options: { readonly root: string }) =>
  HttpRouter.use(Effect.fn(function*(router) {
    const config = yield* AppConfig
    const fileSystem = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const platform = yield* HttpPlatform.HttpPlatform
    const files = yield* Effect.orDie(HttpStaticServer.make({ root: options.root }))
    const indexFile = path.join(options.root, "index.html")

    const notBuilt = HttpServerResponse.text(
      [
        "Open Seats server is running, but the website has not been built yet.",
        "",
        `For development: run "pnpm dev" and open ${config.webOrigin}`,
        `To serve the website from here: run "pnpm build" and reload this page.`,
        ""
      ].join("\n")
    )

    const appShell = Effect.fn("StaticSite.appShell")(function*(pathname: string) {
      if (path.extname(pathname) !== "") return notFound
      if (yield* fileSystem.exists(indexFile)) {
        return yield* platform.fileResponse(indexFile, {
          contentType: "text/html; charset=utf-8",
          headers: { "cache-control": "no-cache" }
        })
      }
      return pathname === "/" ? notBuilt : notFound
    }, Effect.orDie)

    yield* router.add(
      "GET",
      "/*",
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const pathname = pathnameOf(request.url)
        if (isReserved(pathname)) return notFound
        return yield* files.pipe(
          Effect.catchIf((error) => error.reason._tag === "RouteNotFound", () => appShell(pathname))
        )
      }).pipe(Effect.catch(HttpServerRespondable.toResponse))
    )
  }))

/** The website built into `apps/web/dist`. */
export const StaticSiteRoute = staticSiteRoute({ root: webDistDir })
