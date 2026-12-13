import { afterEach, describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { freshState, loadState, STORAGE_KEY } from "../src/merchant-onboarding/draft.ts"
import Landing from "../src/merchant-onboarding/Landing.tsx"

afterEach(() => vi.unstubAllGlobals())

describe("merchant onboarding", () => {
  it("keeps all three setup links and the member switch on the same site", () => {
    const html = renderToStaticMarkup(createElement(Landing))
    expect(html.match(/href="\/merchant-onboarding\/setup"/g)).toHaveLength(3)
    expect(html).toMatch(/href="\/"[^>]*>Switch to Bilt member/)
    expect(html).not.toContain('href="/onboarding"')
  })

  it("resumes only the merchant draft unless a new business type is requested", () => {
    const params = new URLSearchParams()
    const draft = { ...freshState(params), screen: 3, goals: ["keep-prices"] }
    const getItem = vi.fn(() => JSON.stringify(draft))
    vi.stubGlobal("localStorage", { getItem })
    expect(loadState(params, 12)).toEqual(draft)
    expect(getItem).toHaveBeenCalledWith(STORAGE_KEY)
    const next = loadState(new URLSearchParams("type=music&hood=Harlem"), 12)
    expect(next.screen).toBe(0)
    expect(next.business).toMatchObject({ typeId: "music", neighborhood: "Harlem" })
  })

  it("lets a browser-only completion publish once before showing the live screen", () => {
    const params = new URLSearchParams()
    const old = { ...freshState(params), screen: 11, requestId: undefined }
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(old) })
    const resumed = loadState(params, 12)
    expect(resumed.screen).toBe(10)
    expect(resumed.requestId).toBeTruthy()
    const live = { ...resumed, screen: 11, studioId: "studio_new" }
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(live) })
    expect(loadState(params, 12)).toEqual(live)
  })

  it("starts safely when a stored draft is unreadable or out of bounds", () => {
    const params = new URLSearchParams()
    for (const saved of ["{", "null", JSON.stringify({ ...freshState(params), screen: 12 })]) {
      vi.stubGlobal("localStorage", { getItem: () => saved })
      expect(loadState(params, 12).screen).toBe(0)
    }
  })
})
