import { afterEach, describe, expect, it, vi } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { freshState, loadState, STORAGE_KEY, updateEstimate, updateProfile } from "../src/merchant-onboarding/draft.ts"
import Landing from "../src/merchant-onboarding/Landing.tsx"

afterEach(() => vi.unstubAllGlobals())

describe("merchant onboarding", () => {
  it("keeps all three setup links and the member switch on the same site", () => {
    const html = renderToStaticMarkup(createElement(Landing))
    expect(html.match(/href="\/merchant-onboarding\/setup"/g)).toHaveLength(3)
    expect(html).toMatch(/href="\/"[^>]*>Switch to Bilt member/)
    expect(html).not.toContain('href="/onboarding"')
  })

  it("starts the questions blank while keeping the known business profile", () => {
    const state = freshState(new URLSearchParams())
    expect(state.business.name).toBeTruthy()
    expect(state.est.booked).toBeNull()
    expect(state.goals).toEqual([])
    expect(state.rules).toEqual({
      floor: null, releaseWindowHours: null, maxSeatsPerSession: null, maxPerBooking: null, neverRelease: []
    })
  })

  it("clears unreached defaults in an older draft and preserves answered or edited rules", () => {
    const params = new URLSearchParams()
    const draft = {
      ...freshState(params), version: undefined, screen: 6,
      rules: { floor: 0.7, releaseWindowHours: 2, maxSeatsPerSession: 4, maxPerBooking: 3, neverRelease: ["Saturday nights"] }
    }
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(draft) })
    expect(loadState(params, 12).rules).toEqual({
      floor: 0.7, releaseWindowHours: 2, maxSeatsPerSession: null, maxPerBooking: 3, neverRelease: []
    })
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

  it("keeps profile edits across business type changes and reloads even when a sample matches", () => {
    const pottery = freshState(new URLSearchParams())
    const restaurant = freshState(new URLSearchParams("type=restaurant&hood=Harlem"))
    const profile = { name: "Test Studio", address: "42 Test St", neighborhood: "Harlem", bookingSystem: "Resy" }
    const edited = updateProfile(pottery, { ...pottery.business, ...profile })
    expect(edited.est.neighborhood).toBe("Harlem")
    const switched = updateEstimate(edited, restaurant.est)
    expect(switched.business).toEqual({ ...restaurant.business, ...profile })
    expect(switched.release).toEqual({ ...restaurant.release, startsAt: pottery.release.startsAt })

    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(switched) })
    const resumed = loadState(new URLSearchParams(), 12)
    const back = updateEstimate(resumed, { ...pottery.est, neighborhood: resumed.est.neighborhood })
    expect(back.business).toEqual({ ...pottery.business, ...profile })
  })

  it("updates untouched sample fields and preserves individual overrides from older drafts", () => {
    const pottery = freshState(new URLSearchParams())
    const restaurant = freshState(new URLSearchParams("type=restaurant"))
    expect(updateEstimate(pottery, restaurant.est).business).toEqual(restaurant.business)

    const old = { ...pottery, business: { ...pottery.business, address: "42 Test St" } }
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(old) })
    const resumed = loadState(new URLSearchParams(), 12)
    const switched = updateEstimate(resumed, restaurant.est)
    expect(switched.business).toEqual({ ...restaurant.business, address: old.business.address })
  })

  it("syncs estimator neighborhood changes without resetting the profile or release", () => {
    const draft = freshState(new URLSearchParams())
    const edited = updateProfile(draft, { ...draft.business, name: "Test Studio" })
    const changed = updateEstimate(edited, { ...edited.est, neighborhood: "Harlem", spots: edited.est.spots + 1 })
    expect(changed.business).toEqual({ ...edited.business, neighborhood: "Harlem" })
    expect(changed.release).toEqual(edited.release)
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
