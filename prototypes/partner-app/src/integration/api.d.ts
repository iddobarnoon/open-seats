import type Anthropic from "@anthropic-ai/sdk"
export interface PartnerServices {
  claude?: {
    model: string
    use<A>(run: (client: Anthropic, signal: AbortSignal) => Promise<A>): Promise<A>
  }
  search?(query: string, location: string, count: number): Promise<readonly {
    position?: number | undefined; title?: string | undefined; url?: string | undefined;
    snippet?: string | undefined; source?: string | undefined
  }[]>
}
import type { DatabaseSync } from "node:sqlite"
export type PartnerHandler = (request: Request) => Promise<Response>
export declare function partnerHandler(sqlite: DatabaseSync, providers?: PartnerServices): PartnerHandler
export declare function createPartnerTables(sqlite: DatabaseSync, inventory: string): void
