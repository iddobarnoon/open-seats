import { createContext, useContext } from "react"
import type { OpenSeatsApi } from "./live.ts"

const ApiContext = createContext<OpenSeatsApi | null>(null)

export const ApiProvider = ApiContext.Provider

export const useApi = (): OpenSeatsApi => {
  const api = useContext(ApiContext)
  if (api === null) throw new Error("useApi must be used inside <ApiProvider>")
  return api
}
