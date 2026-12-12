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
  readonly isError: boolean
  readonly text: string
  readonly data: unknown
}

export type BiltCallError = BiltNotConnected | BiltMcpError | BiltRateLimited

export class BiltMember extends Context.Service<BiltMember, {
  readonly beginSignIn: Effect.Effect<{ readonly authorizationUrl: string }>
  completeSignIn(input: { readonly code: string; readonly state: string }): Effect.Effect<BiltConnection, BiltAuthError>
  readonly connection: Effect.Effect<BiltConnection>
  readonly disconnect: Effect.Effect<BiltConnection>
  readonly listTools: Effect.Effect<ReadonlyArray<BiltTool>, BiltCallError>
  callTool(name: string, args?: Record<string, unknown>): Effect.Effect<BiltToolResult, BiltCallError>
  profile(options?: { readonly refresh?: boolean }): Effect.Effect<BiltProfile, BiltCallError>
}>()("open-seats/BiltMember") {}
