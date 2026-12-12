import { Config, Context, Effect, Layer, Option, Redacted } from "effect"
import * as Path from "node:path"
import { fileURLToPath } from "node:url"
import type { BookingMode } from "@open-seats/domain"

/** The repository root, so relative paths mean the same thing whatever the working directory is. */
export const repoRoot = Path.resolve(Path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..")

/**
 * Everything the server reads from the environment, resolved once at startup.
 * Keys are optional: a missing key makes that feature fail with
 * `ServiceNotConfigured` instead of stopping the whole server.
 */
export interface AppConfigShape {
  readonly port: number
  /** Where the member's browser reaches the web app (used for links in notifications). */
  readonly webOrigin: string
  /** Absolute folder for the SQLite file (`open-seats.db`) and saved screenshots (`screenshots/`). */
  readonly dataDir: string
  readonly timeZone: string
  readonly holdMinutes: number
  readonly pointsPerDollar: number
  readonly scanIntervalMinutes: number
  readonly bookerMode: BookingMode
  readonly anthropic: {
    readonly apiKey: Option.Option<Redacted.Redacted<string>>
    readonly model: string
  }
  readonly string: {
    readonly apiKey: Option.Option<Redacted.Redacted<string>>
    /** Web Access REST API (fetch, search, site integrations). */
    readonly webAccessBase: string
    /** String Browser REST + WebSocket host. */
    readonly browserBase: string
  }
  readonly biltMcp: {
    readonly url: string
    readonly clientId: string
    readonly authorizationEndpoint: string
    readonly tokenEndpoint: string
    /** Must match exactly what Bilt registered: http://localhost:45454/callback */
    readonly redirectUri: string
    readonly scope: string
  }
  readonly biltCheckout: {
    readonly clientId: string
    readonly clientSecret: Option.Option<Redacted.Redacted<string>>
    readonly tokenUrl: string
    readonly apiBase: string
    /** `${pageBase}/{sessionId}#launchCode={launchCode}` is the hosted checkout page. */
    readonly pageBase: string
  }
}

const optionalRedacted = (name: string) =>
  Config.Redacted(name).pipe(
    Config.option,
    // An empty value in .env means "not set".
    Config.map(Option.filter((value) => Redacted.value(value).trim().length > 0))
  )

const config = Config.all({
  port: Config.Port("PORT").pipe(Config.withDefault(45454)),
  webOrigin: Config.String("WEB_ORIGIN").pipe(Config.withDefault("http://localhost:5173")),
  dataDir: Config.String("DATA_DIR").pipe(Config.withDefault("data")),
  timeZone: Config.String("TIME_ZONE").pipe(Config.withDefault("America/New_York")),
  holdMinutes: Config.Int("HOLD_MINUTES").pipe(Config.withDefault(10)),
  pointsPerDollar: Config.Int("POINTS_PER_DOLLAR").pipe(Config.withDefault(100)),
  scanIntervalMinutes: Config.Int("SCAN_INTERVAL_MINUTES").pipe(Config.withDefault(30)),
  bookerMode: Config.Literals(["dry-run", "live"], "BOOKER_MODE").pipe(Config.withDefault("dry-run")),
  anthropicApiKey: optionalRedacted("ANTHROPIC_API_KEY"),
  anthropicModel: Config.String("ANTHROPIC_MODEL").pipe(Config.withDefault("claude-opus-5-5")),
  stringApiKey: optionalRedacted("STRING_API_KEY"),
  stringWebAccessBase: Config.String("STRING_WEB_ACCESS_BASE").pipe(
    Config.withDefault("https://request.usestring.ai")
  ),
  stringBrowserBase: Config.String("STRING_BROWSER_BASE").pipe(Config.withDefault("https://browser.usestring.ai")),
  biltMcpUrl: Config.String("BILT_MCP_URL").pipe(Config.withDefault("https://mcp.bilt.com/mcp")),
  biltMcpClientId: Config.String("BILT_MCP_CLIENT_ID").pipe(Config.withDefault("hackathon-connector")),
  biltAuthorizationEndpoint: Config.String("BILT_AUTHORIZATION_ENDPOINT").pipe(
    Config.withDefault("https://www.bilt.com/realms/BILT/protocol/openid-connect/auth")
  ),
  biltTokenEndpoint: Config.String("BILT_TOKEN_ENDPOINT").pipe(
    Config.withDefault("https://www.bilt.com/realms/BILT/protocol/openid-connect/token")
  ),
  biltRedirectUri: Config.String("BILT_REDIRECT_URI").pipe(Config.withDefault("http://localhost:45454/callback")),
  biltScope: Config.String("BILT_SCOPE").pipe(Config.withDefault("member:account:manage")),
  checkoutClientId: Config.String("BILT_CHECKOUT_CLIENT_ID").pipe(Config.withDefault("partner-bilt-hackathon")),
  checkoutClientSecret: optionalRedacted("BILT_CHECKOUT_CLIENT_SECRET"),
  checkoutTokenUrl: Config.String("BILT_CHECKOUT_TOKEN_URL").pipe(
    Config.withDefault("https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token")
  ),
  checkoutApiBase: Config.String("BILT_CHECKOUT_API_BASE").pipe(
    Config.withDefault("https://staging.partnerapi.biltrewards.com")
  ),
  checkoutPageBase: Config.String("BILT_CHECKOUT_PAGE_BASE").pipe(
    Config.withDefault("https://staging.biltrewards.com/checkout")
  )
})

export class AppConfig extends Context.Service<AppConfig, AppConfigShape>()("open-seats/AppConfig") {
  static readonly layer = Layer.effect(
    AppConfig,
    Effect.gen(function*() {
      const c = yield* config
      return AppConfig.of({
        port: c.port,
        webOrigin: c.webOrigin.replace(/\/+$/, ""),
        dataDir: Path.resolve(repoRoot, c.dataDir),
        timeZone: c.timeZone,
        holdMinutes: c.holdMinutes,
        pointsPerDollar: c.pointsPerDollar,
        scanIntervalMinutes: c.scanIntervalMinutes,
        bookerMode: c.bookerMode === "live" ? "live" : "dry_run",
        anthropic: { apiKey: c.anthropicApiKey, model: c.anthropicModel },
        string: {
          apiKey: c.stringApiKey,
          webAccessBase: c.stringWebAccessBase.replace(/\/+$/, ""),
          browserBase: c.stringBrowserBase.replace(/\/+$/, "")
        },
        biltMcp: {
          url: c.biltMcpUrl,
          clientId: c.biltMcpClientId,
          authorizationEndpoint: c.biltAuthorizationEndpoint,
          tokenEndpoint: c.biltTokenEndpoint,
          redirectUri: c.biltRedirectUri,
          scope: c.biltScope
        },
        biltCheckout: {
          clientId: c.checkoutClientId,
          clientSecret: c.checkoutClientSecret,
          tokenUrl: c.checkoutTokenUrl,
          apiBase: c.checkoutApiBase.replace(/\/+$/, ""),
          pageBase: c.checkoutPageBase.replace(/\/+$/, "")
        }
      })
    })
  )
}
