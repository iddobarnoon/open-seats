import { Context, type Effect } from "effect"
import type {
  BiltAuthError,
  BiltConnection,
  BiltMcpError,
  BiltNotConnected,
  BiltProfile,
  BiltRateLimited,
  BiltTool
} from "@open-seats/domain"

export interface BiltToolResult {
  /** The MCP `isError` flag. */
  readonly isError: boolean
  /** All text content blocks joined. */
  readonly text: string
  /** `structuredContent` when the tool returned it, else the text parsed as JSON, else null. */
  readonly data: unknown
}

export type BiltCallError = BiltNotConnected | BiltMcpError | BiltRateLimited

/**
 * The member's Bilt account through the Bilt Member MCP (https://mcp.bilt.com/mcp).
 * OAuth 2.1 authorization code + PKCE with the public client `hackathon-connector`;
 * the redirect is fixed to http://localhost:45454/callback, which this server serves.
 * Access tokens last 15 minutes and are refreshed automatically; Bilt allows
 * 60 tool calls per minute per member, so reads are cached.
 *
 * Implemented in bilt/BiltMemberLive.ts.
 */
export class BiltMember extends Context.Service<BiltMember, {
  /** Stores a fresh PKCE verifier + state and returns the Bilt authorization URL to open. */
  readonly beginSignIn: Effect.Effect<{ readonly authorizationUrl: string }>
  /** Exchanges the code from the OAuth redirect for tokens and stores them. */
  completeSignIn(input: { readonly code: string; readonly state: string }): Effect.Effect<BiltConnection, BiltAuthError>
  readonly connection: Effect.Effect<BiltConnection>
  /** Forgets the stored tokens. */
  readonly disconnect: Effect.Effect<BiltConnection>
  readonly listTools: Effect.Effect<ReadonlyArray<BiltTool>, BiltCallError>
  callTool(name: string, args?: Record<string, unknown>): Effect.Effect<BiltToolResult, BiltCallError>
  /** Normalized account read (points, tier, home), cached for five minutes. */
  profile(options?: { readonly refresh?: boolean }): Effect.Effect<BiltProfile, BiltCallError>
}>()("open-seats/BiltMember") {}
