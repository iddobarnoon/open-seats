import { Effect, FileSystem, Path } from "effect"
import { HttpPlatform, HttpRouter, HttpServerResponse } from "effect/http"
import { AppConfig } from "../AppConfig.ts"

/**
 * True for a plain PNG file name such as `order-1234.png`: no directory, no
 * `..`, no drive or stream separator, not a dot-file.
 */
export const isScreenshotName = (name: string): boolean =>
  /^[^/\\:\0]+\.png$/i.test(name) && !name.includes("..") && !name.startsWith(".")

const notFound = HttpServerResponse.text("No such screenshot", { status: 404 })

/**
 * `GET /api/files/screenshots/:name`: a booking screenshot saved by the booker
 * in `${dataDir}/screenshots/`. Only plain `.png` file names are served.
 */
export const ScreenshotsRoute = HttpRouter.use(Effect.fn(function*(router) {
  const config = yield* AppConfig
  const fileSystem = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const platform = yield* HttpPlatform.HttpPlatform
  const directory = path.join(config.dataDir, "screenshots")

  yield* router.add(
    "GET",
    "/api/files/screenshots/:name",
    Effect.gen(function*() {
      const { name } = yield* HttpRouter.params
      if (name === undefined || !isScreenshotName(name)) {
        return HttpServerResponse.text("Screenshots are plain .png file names", { status: 400 })
      }
      const file = path.join(directory, name)
      const info = yield* fileSystem.stat(file)
      if (info.type !== "File") return notFound
      return yield* platform.fileResponse(file, { contentType: "image/png" })
    }).pipe(
      Effect.catchIf((error) => error.reason._tag === "NotFound", () => Effect.succeed(notFound)),
      // Anything else (permissions, a broken disk) is unexpected: answer 500.
      Effect.orDie
    )
  )
}))
