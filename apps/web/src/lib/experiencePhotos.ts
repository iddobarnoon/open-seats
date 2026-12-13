import type { Category, Listing } from "../api/types.ts"
import art from "../../../../prototypes/merchant-onboarding/public/hero/art-studio.png"
import flowers from "../../../../prototypes/merchant-onboarding/public/hero/flower-table.webp"
import jazz from "../../../../prototypes/merchant-onboarding/public/hero/jazz-piano.webp"
import wheel from "../../../../prototypes/merchant-onboarding/public/hero/pottery-studio.webp"
import bathhouse from "../../../../prototypes/merchant-onboarding/public/hero/bathhouse.jpg"
import yoga from "../../../../prototypes/merchant-onboarding/public/hero/yoga-studio.webp"
import comedy from "../../../../prototypes/merchant-onboarding/public/scenes/comedy-2.webp"
import stage from "../../../../prototypes/merchant-onboarding/public/scenes/comedy-1.webp"
import kitchen from "../../../../prototypes/merchant-onboarding/public/scenes/cooking-1.webp"
import dancing from "../../../../prototypes/merchant-onboarding/public/scenes/dance-1.webp"
import studio from "../../../../prototypes/merchant-onboarding/public/scenes/pottery-2.webp"
import shelves from "../../../../prototypes/merchant-onboarding/public/scenes/pottery-shelves.webp"
import dinner from "../../../../prototypes/merchant-onboarding/public/scenes/restaurant-2.webp"
import fashion from "../../../../prototypes/merchant-onboarding/public/hero/fashion-show.webp"
import coasters from "../assets/experiences/coasters.webp"
import dateNight from "../assets/experiences/date.webp"
import mobility from "../assets/experiences/mobility.webp"
import pasta from "../assets/experiences/pasta.webp"
import print from "../assets/experiences/print.webp"
import rug from "../assets/experiences/rug.webp"
import salsa from "../assets/experiences/salsa.webp"
import afterDark from "../assets/experiences/tufting-night.webp"

type Subject = Pick<Listing, "title" | "category">

const categories: Record<Category, string> = {
  pottery: wheel, tufting: rug, art, craft: flowers, cooking: kitchen, fitness: mobility,
  dance: dancing, music: "/img/gig.webp", comedy, theater: stage, wellness: "/img/sauna.webp",
  social: "/img/supper.webp", talk: "/img/bookstore.webp", other: dinner
}

// Different dates of an experience should keep the same image. Match the activity
// before using a category default, including for newly onboarded studios.
export function experiencePhoto({ title, category }: Subject): string {
  if (/screen[ -]?print|risograph|linocut/i.test(title)) return print
  if (/pasta|tagliatelle|ravioli/i.test(title)) return pasta
  if (/ramen|noodle/i.test(title)) return "/img/ramen.webp"
  if (/yoga|vinyasa/i.test(title)) return yoga
  if (/pilates|reformer/i.test(title)) return "/img/pilates.webp"
  if (/salsa|bachata/i.test(title)) return salsa
  if (/jazz|piano/i.test(title)) return jazz
  if (/bathhouse|thermal bath/i.test(title)) return bathhouse
  if (/fashion|runway/i.test(title)) return fashion
  if (category === "pottery") {
    if (/date night|couples/i.test(title)) return dateNight
    if (/hand[ -]?build|glaze|mugs|planters/i.test(title)) return shelves
    if (/^wheel throwing$|open studio/i.test(title)) return studio
  }
  if (category === "tufting") {
    if (/after dark/i.test(title)) return afterDark
    if (/coasters|wall art/i.test(title)) return coasters
  }
  return categories[category]
}

export function listingImage(listing: Subject & Pick<Listing, "imageUrl">): string {
  return listing.imageUrl?.trim() || experiencePhoto(listing)
}
