import { describe, expect, it } from "vitest"
import { Category } from "@open-seats/domain"
import { experiencePhoto, listingImage } from "../src/lib/experiencePhotos.ts"

describe("experience thumbnails", () => {
  it("prefers supplied photos and handles missing or blank URLs", () => {
    const listing = { title: "Handmade Pasta Night", category: "cooking" } as const
    const imageUrl = "https://example.com/pasta.jpg"
    expect(listingImage({ ...listing, imageUrl })).toBe(imageUrl)
    for (const missing of [null, "", "   "]) {
      expect(listingImage({ ...listing, imageUrl: missing })).toBe(experiencePhoto(listing))
    }
  })

  it("provides a local photo for every category", () => {
    for (const category of Category.literals) {
      expect(experiencePhoto({ title: "New session", category })).toMatch(/\.(png|webp|jpg)$/)
    }
  })

  it("distinguishes workshops within a category and keeps a photo consistent across dates", () => {
    const titles = ["Rug Tufting Workshop: Make a 2x2 Rug", "Intro to Tufting: Coasters & Wall Art", "Tufting After Dark"]
    const images = titles.map(title => experiencePhoto({ title, category: "tufting" }))
    expect(new Set(images).size).toBe(3)
    expect(experiencePhoto({ title: "Tufting After Dark – Friday", category: "tufting" })).toBe(images[2])
  })
})
