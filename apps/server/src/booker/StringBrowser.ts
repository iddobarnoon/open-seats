/**
 * String Browser, as the booker uses it.
 *
 * - The session's life (create, end, replay link) goes over the Sessions REST
 *   API, which has typed errors for limits and credit and lets us set the
 *   viewport and the recording.
 * - Everything done in the page goes through String Browser's own MCP server
 *   (`/mcp`): accessibility snapshots with element refs, and clicks and typing
 *   with human input. It is plain HTTPS, so it works behind an HTTP proxy.
 * - The one PNG we keep at the end comes from a single CDP command over the
 *   session's WebSocket, because the MCP server's screenshots are JPEG only.
 *
 * Docs: https://docs.usestring.ai/string-browser/mcp and …/api.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { Duration, Effect, Redacted, Schedule, Schema, type Scope } from "effect"
import { BookingError } from "@open-seats/domain"

/** The browser did not answer, or answered something we cannot read. Internal to the booker. */
export class BrowserError extends Schema.TaggedError<BrowserError>()("BrowserError", {
  message: Schema.String,
  /** String's error code when it sent one, such as `session_ended`. */
  code: Schema.NullOr(Schema.String)
}) {}

/** The String Browser MCP tools the booker calls. */
export type BrowserTool =
  | "browser_navigate"
  | "browser_snapshot"
  | "browser_click"
  | "browser_type"
  | "browser_select_option"
  | "browser_press_key"
  | "browser_handle_dialog"
  | "browser_wait_for"
  | "browser_take_screenshot"

/** What a tool answered. `ok: false` is the tool's own refusal ("ref_stale: …"), which the model can act on. */
export interface ToolReply {
  readonly ok: boolean
  readonly text: string
  /** The leading error code of a refusal, such as `ref_stale`. */
  readonly code: string | null
  readonly images: ReadonlyArray<{ readonly mediaType: string; readonly data: string }>
}

export interface BrowserSession {
  readonly id: string
  /** Live-view link for an iframe. Valid for an hour, or until the session ends. */
  readonly watchUrl: string | null
  readonly call: (tool: BrowserTool, args: Readonly<Record<string, unknown>>) => Effect.Effect<ToolReply, BrowserError>
  /** A PNG of what is in view in the tab showing `pageUrl`, or in the first tab. */
  readonly capturePng: (pageUrl: string | null) => Effect.Effect<Uint8Array, BrowserError>
  /** A link that replays the session's recording, or null when there is none. Valid for one hour. */
  readonly replayUrl: Effect.Effect<string | null>
}

export interface BrowserBackend {
  /** Starts a session. Closing the scope ends it, whatever happened in between. */
  readonly open: (options: {
    readonly labels: Readonly<Record<string, string>>
  }) => Effect.Effect<BrowserSession, BookingError, Scope.Scope>
}

// ---- settings ------------------------------------------------------------------

/**
 * A booking is bounded to ten minutes by the loop; the session gets a little
 * more for the last screenshot. The Free plan's longest session is 15 minutes.
 */
const SESSION_TIMEOUT = "13m"
/** Ends a session nobody is driving, for instance after our process was killed. */
const SESSION_IDLE = "5m"
/** How long a create waits for a free browser when all of the plan's are busy. */
const SESSION_QUEUE = "15s"
/** Small enough to read in an embedded live view, wide enough for desktop layouts. */
const VIEWPORT = { width: 1280, height: 800 }
/** The MCP server ends a call after 55 seconds; give it time to say so itself. */
const TOOL_TIMEOUT_MS = 70_000

// ---- wire formats --------------------------------------------------------------

const SessionJson = Schema.fromJsonString(Schema.Struct({
  id: Schema.String,
  cdpUrl: Schema.optional(Schema.NullOr(Schema.String)),
  watchUrl: Schema.optional(Schema.NullOr(Schema.String))
}))

const ErrorJson = Schema.fromJsonString(Schema.Struct({
  code: Schema.optional(Schema.NullOr(Schema.String)),
  detail: Schema.optional(Schema.NullOr(Schema.String))
}))

const LinkJson = Schema.fromJsonString(Schema.Struct({ url: Schema.String }))

const LimitsJson = Schema.fromJsonString(Schema.Struct({
  concurrentSessions: Schema.optional(Schema.Struct({ limit: Schema.Number, used: Schema.Number })),
  createsPerMinute: Schema.optional(Schema.Struct({ limit: Schema.Number, remaining: Schema.Number })),
  maxTimeout: Schema.String
}))
export type Limits = typeof LimitsJson.Type

const McpReply = Schema.Struct({
  isError: Schema.optional(Schema.NullOr(Schema.Boolean)),
  content: Schema.optional(Schema.Array(Schema.Struct({
    type: Schema.String,
    text: Schema.optional(Schema.String),
    data: Schema.optional(Schema.String),
    mimeType: Schema.optional(Schema.String)
  })))
})

const actionTypes = {
  browser_navigate: "navigate",
  browser_click: "click",
  browser_type: "write",
  browser_select_option: "selectOption",
  browser_press_key: "press",
  browser_handle_dialog: "handleDialog",
  browser_wait_for: "wait"
} as const

const actionRequest = (tool: BrowserTool, args: Readonly<Record<string, unknown>>, sessionId: string) => {
  if (tool === "browser_snapshot" || tool === "browser_take_screenshot") {
    return { name: tool, arguments: { sessionId, ...args } }
  }
  let fields = args
  if (tool === "browser_select_option") fields = { ref: args.ref, value: args.values }
  if (tool === "browser_wait_for" && typeof args.time === "number") fields = { milliseconds: args.time * 1000 }
  return { name: "browser_interact", arguments: { sessionId, actions: [{ type: actionTypes[tool], ...fields }] } }
}

const ActionReport = Schema.fromJsonString(Schema.Struct({
  steps: Schema.Array(Schema.Struct({
    ok: Schema.Boolean,
    code: Schema.optional(Schema.String),
    message: Schema.optional(Schema.String)
  })),
  partial: Schema.optional(Schema.Boolean)
}))

// String returns a one-line JSON action report followed by the tab snapshot.
// An MCP success can still contain a failed action.
const actionReply = (text: string): ToolReply => {
  const newline = text.indexOf("\n")
  const report = Schema.decodeUnknownOption(ActionReport)(newline < 0 ? text : text.slice(0, newline))
  if (report._tag === "None" || report.value.partial || report.value.steps.length !== 1) {
    return { ok: false, code: null, text: "String did not verify the requested action.", images: [] }
  }
  const step = report.value.steps[0]!
  if (!step.ok) return { ok: false, code: step.code ?? null, text: step.message ?? "String could not complete the action.", images: [] }
  return { ok: true, code: null, text: newline < 0 ? "" : text.slice(newline + 1).trimStart(), images: [] }
}

const CdpMessage = Schema.fromJsonString(Schema.Struct({
  id: Schema.optional(Schema.Number),
  result: Schema.optional(Schema.Unknown),
  error: Schema.optional(Schema.Struct({ message: Schema.String }))
}))
const CdpTargets = Schema.Struct({
  targetInfos: Schema.Array(Schema.Struct({ targetId: Schema.String, type: Schema.String, url: Schema.String }))
})
const CdpAttached = Schema.Struct({ sessionId: Schema.String })
const CdpScreenshot = Schema.Struct({ data: Schema.String })

const describe = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause))

// ---- one PNG over CDP ----------------------------------------------------------

/**
 * Opens the session's CDP WebSocket, captures one PNG and closes it again. The
 * session is a keep-alive one, so this extra client coming and going does not
 * end it.
 */
const capturePngOverCdp = (cdpUrl: string, pageUrl: string | null, signal: AbortSignal): Promise<Uint8Array> =>
  new Promise<Uint8Array>((resolve, reject) => {
    const socket = new WebSocket(cdpUrl)
    const waiting = new Map<number, { resolve: (result: unknown) => void; reject: (error: Error) => void }>()
    let nextId = 0
    let settled = false

    const finish = (outcome: () => void) => {
      if (settled) return
      settled = true
      signal.removeEventListener("abort", onAbort)
      socket.close()
      outcome()
    }
    const fail = (message: string) => finish(() => reject(new Error(message)))
    const onAbort = () => fail("interrupted")
    signal.addEventListener("abort", onAbort)

    const send = (method: string, params: Record<string, unknown>, sessionId?: string) =>
      new Promise<unknown>((res, rej) => {
        const id = ++nextId
        waiting.set(id, { resolve: res, reject: rej })
        socket.send(JSON.stringify(sessionId === undefined ? { id, method, params } : { id, method, params, sessionId }))
      })

    socket.addEventListener("message", (event) => {
      const message = Schema.decodeUnknownOption(CdpMessage)(String(event.data))
      if (message._tag === "None" || message.value.id === undefined) return
      const waiter = waiting.get(message.value.id)
      if (waiter === undefined) return
      waiting.delete(message.value.id)
      if (message.value.error !== undefined) waiter.reject(new Error(message.value.error.message))
      else waiter.resolve(message.value.result)
    })
    socket.addEventListener("error", () => fail("the session's CDP connection failed"))
    socket.addEventListener("close", () => fail("the session's CDP connection closed early"))
    socket.addEventListener("open", () => {
      const capture = async () => {
        const { targetInfos } = Schema.decodeUnknownSync(CdpTargets)(await send("Target.getTargets", {}))
        const pages = targetInfos.filter((target) => target.type === "page")
        const page = pages.find((target) => target.url === pageUrl)
        if (page === undefined) throw new Error("the session has no page to capture")
        const attached = Schema.decodeUnknownSync(CdpAttached)(
          await send("Target.attachToTarget", { targetId: page.targetId, flatten: true })
        )
        const shot = Schema.decodeUnknownSync(CdpScreenshot)(
          await send("Page.captureScreenshot", { format: "png" }, attached.sessionId)
        )
        return Buffer.from(shot.data, "base64")
      }
      capture().then(
        (png) => finish(() => resolve(png)),
        (cause: unknown) => fail(describe(cause))
      )
    })
  })

// ---- the client ----------------------------------------------------------------

const createRefusal = (status: number, code: string | null, detail: string | null, retryAfter: string | null): string => {
  const wait = retryAfter === null ? "in a moment" : `in ${retryAfter} seconds`
  switch (code) {
    case "credits_exhausted":
      return "The String account is out of credit, so no browser could be started. Add funds in the String dashboard (portal.usestring.ai), then run the booking again."
    case "top_up_required":
      return "The String account needs its first top-up for what this booking asked for. Add funds in the String dashboard (portal.usestring.ai), then run the booking again."
    case "key_spend_cap":
      return "The String API key has reached its spend cap, so no browser could be started. Raise the cap in the String dashboard, then run the booking again."
    case "concurrency_limit":
      return "All of the String plan's browsers are busy (the Free plan runs 3 at once). Wait for a running booking to finish, then run this one again."
    case "rate_limited":
      return `Too many String browser sessions were started in the last minute. Run the booking again ${wait}.`
    case "no_capacity":
      return `String had no free browser just now. Run the booking again ${wait}.`
    case "credential_missing":
    case "credential_malformed":
    case "key_unknown":
    case "scope_missing":
      return `String rejected STRING_API_KEY (${code}). Check the key in .env; it must be an active key that can start browsers.`
    default:
      return `String Browser did not start a session (HTTP ${status}${code === null ? "" : `, ${code}`})${
        detail === null ? "." : `: ${detail}`
      }`
  }
}

/**
 * A client for one String organization. `open` is the only call that starts a
 * session, and it starts exactly one.
 */
export const makeStringBrowser = (options: {
  readonly apiKey: Redacted.Redacted<string>
  /** `https://browser.usestring.ai`, without a trailing slash. */
  readonly baseUrl: string
}) => {
  const authorization = () => ({ Authorization: `Bearer ${Redacted.value(options.apiKey)}` })

  const rest = (method: "GET" | "POST" | "DELETE", path: string, body?: unknown, idempotencyKey?: string) =>
    Effect.tryPromise({
      try: async (signal) => {
        const response = await fetch(`${options.baseUrl}${path}`, {
          method,
          signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
          headers: { ...authorization(), ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) })
        })
        return { status: response.status, text: await response.text(), retryAfter: response.headers.get("retry-after"), location: response.headers.get("location") }
      },
      catch: (cause) => new BrowserError({ message: `String Browser could not be reached: ${describe(cause)}`, code: null })
    })

  const refusal = (response: { readonly status: number; readonly text: string }) => {
    const parsed = Schema.decodeUnknownOption(ErrorJson)(response.text)
    return parsed._tag === "Some"
      ? { code: parsed.value.code ?? null, detail: parsed.value.detail ?? null }
      : { code: null, detail: null }
  }

  /** `GET /v1/limits`: what a create is held to. Starts nothing and counts against nothing. */
  const limits: Effect.Effect<Limits, BrowserError> = rest("GET", "/v1/limits").pipe(
    Effect.flatMap((response) =>
      Schema.decodeUnknownEffect(LimitsJson)(response.text).pipe(
        Effect.mapError(() =>
          new BrowserError({ message: `String Browser limits read failed (HTTP ${response.status})`, code: refusal(response).code })
        )
      )
    )
  )

  /**
   * A fresh replay link for a recorded session, also after it has ended (the
   * recording is kept 30 days). Each link works for one hour.
   */
  const replayLink = (sessionId: string): Effect.Effect<string, BrowserError> =>
    rest("POST", `/v1/sessions/${encodeURIComponent(sessionId)}/links`, { type: "replay" }).pipe(
      Effect.flatMap((response) =>
        Schema.decodeUnknownEffect(LinkJson)(response.text).pipe(
          Effect.mapError(() => {
            const { code, detail } = refusal(response)
            return new BrowserError({ message: detail ?? `no replay link (HTTP ${response.status})`, code })
          })
        )
      ),
      Effect.map((link) => link.url)
    )

  const endSession = (sessionId: string) =>
    rest("DELETE", `/v1/sessions/${encodeURIComponent(sessionId)}`).pipe(
      Effect.flatMap((response) =>
        // 404, 409 and 410 mean it is already gone, which is what we want.
        (response.status >= 200 && response.status < 300) || [404, 409, 410].includes(response.status)
          ? Effect.void
          : Effect.fail(new BrowserError({ message: `HTTP ${response.status}`, code: refusal(response).code }))
      ),
      Effect.retry(Schedule.spaced("1 second").pipe(Schedule.upTo({ times: 2 }))),
      Effect.timeout("20 seconds"),
      Effect.catch((error) =>
        Effect.logWarning(
          `String session ${sessionId} may still be running (it ends by itself after ${SESSION_IDLE} idle): ${error.message}`
        )
      )
    )

  const createSession = (labels: Readonly<Record<string, string>>, record: boolean) =>
    rest("POST", "/v1/sessions", {
      // Kept alive between tool calls: the MCP server connects for each one.
      keepAlive: true,
      timeout: SESSION_TIMEOUT,
      idle: SESSION_IDLE,
      queue: SESSION_QUEUE,
      viewport: VIEWPORT,
      // A US exit that keeps one address for the whole session. Residential exits need a paid plan.
      proxy: { type: "datacenter", country: "US" },
      record,
      labels
    }, crypto.randomUUID()).pipe(
      Effect.retry({times: 1}),
      Effect.mapError(() => new BookingError({ message: "String did not acknowledge the session request. Any unclaimed session expires automatically." }))
    )

  const open: BrowserBackend["open"] = Effect.fnUntraced(function*({ labels }) {
    // The MCP connection first, so a failure here costs no session.
    const mcp = yield* Effect.acquireRelease(
      Effect.tryPromise({
        try: async () => {
          const client = new Client({ name: "open-seats-booker", version: "0.1.0" })
          await client.connect(
            new StreamableHTTPClientTransport(new URL(`${options.baseUrl}/mcp`), {
              requestInit: { headers: authorization() }
            })
          )
          return client
        },
        catch: (cause) =>
          new BookingError({ message: `String Browser's MCP server could not be reached: ${describe(cause)}. No browser was started.` })
      }),
      (client) => Effect.promise(() => client.close().catch(() => undefined))
    )

    const handle = yield* Effect.acquireRelease(
      Effect.gen(function*() {
        let response = yield* createSession(labels, true)
        if (response.status === 403 && refusal(response).code === "recording_disabled") {
          // The organization never records: book without a replay.
          response = yield* createSession(labels, false)
        }
        if (response.status !== 201) {
          const { code, detail } = refusal(response)
          return yield* new BookingError({ message: createRefusal(response.status, code, detail, response.retryAfter) })
        }
        const parsed = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ id: Schema.NonEmptyString })))(response.text)
        const id = parsed._tag === "Some" ? parsed.value.id : /\/v1\/sessions\/([a-zA-Z0-9_-]+)$/.exec(response.location ?? "")?.[1]
        if (!id) return yield* new BookingError({ message: "String did not return a session ID for cleanup. Its idle timeout still applies." })
        return { id, response }
      }),
      (session) => endSession(session.id)
    )
    const created = yield* Schema.decodeUnknownEffect(SessionJson)(handle.response.text).pipe(
      Effect.mapError(() => new BookingError({ message: "String returned an unreadable session. The session has been released." }))
    )
    const cdpUrl = created.cdpUrl == null ? null : Redacted.make(created.cdpUrl)

    const call: BrowserSession["call"] = (tool, args) =>
      Effect.tryPromise({
        try: (signal) =>
          mcp.callTool(actionRequest(tool, args, created.id), undefined, {
            signal,
            timeout: TOOL_TIMEOUT_MS
          }),
        catch: (cause) => new BrowserError({ message: `the browser did not answer ${tool}: ${describe(cause)}`, code: null })
      }).pipe(
        Effect.flatMap((raw) =>
          Schema.decodeUnknownEffect(McpReply)(raw).pipe(
            Effect.mapError(() => new BrowserError({ message: `the browser's answer to ${tool} could not be read`, code: null }))
          )
        ),
        Effect.map((reply): ToolReply => {
          const parts = reply.content ?? []
          const text = parts.flatMap((part) => (part.type === "text" && part.text !== undefined ? [part.text] : [])).join("\n")
          const ok = reply.isError !== true
          if (ok && tool !== "browser_snapshot" && tool !== "browser_take_screenshot") return actionReply(text)
          return {
            ok,
            text,
            code: ok ? null : /^([a-z][a-z_]*):/.exec(text)?.[1] ?? null,
            images: parts.flatMap((part) =>
              part.type === "image" && part.data !== undefined
                ? [{ mediaType: part.mimeType ?? "image/jpeg", data: part.data }]
                : []
            )
          }
        })
      )

    const capturePng: BrowserSession["capturePng"] = (pageUrl) =>
      cdpUrl === null
        ? Effect.fail(new BrowserError({ message: "the session has no CDP address", code: null }))
        : Effect.tryPromise({
          try: (signal) => capturePngOverCdp(Redacted.value(cdpUrl), pageUrl, signal),
          catch: (cause) => new BrowserError({ message: `PNG capture failed: ${describe(cause)}`, code: null })
        }).pipe(
          Effect.timeoutOrElse({
            duration: Duration.seconds(20),
            orElse: () => Effect.fail(new BrowserError({ message: "PNG capture timed out", code: null }))
          })
        )

    const session: BrowserSession = {
      id: created.id,
      watchUrl: created.watchUrl ?? null,
      call,
      capturePng,
      replayUrl: replayLink(created.id).pipe(
        Effect.timeout("15 seconds"),
        Effect.catch((error) => Effect.logDebug(`No replay link: ${error.message}`).pipe(Effect.as(null)))
      )
    }
    return session
  })

  return { open, limits, replayLink } satisfies BrowserBackend & Record<string, unknown>
}
