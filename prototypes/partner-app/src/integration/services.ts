import { AsyncLocalStorage } from "node:async_hooks"
import type { PartnerServices } from "./api.d.ts"

export const services = new AsyncLocalStorage<PartnerServices>()
