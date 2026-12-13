export interface PricingInput {
  readonly listPriceCents: number
  readonly hoursUntilStart: number
  readonly capacity: number | null
  readonly seatsLeft: number | null
}

export interface Quote {
  readonly openSeatPriceCents: number
  readonly discountPct: number
  readonly pointsPrice: number
}

export interface PricingOptions {
  readonly pointsPerDollar: number
  readonly baseDiscountPct: number
  readonly maxDiscountPct: number
}

export const defaultPricingOptions: PricingOptions = {
  pointsPerDollar: 100,
  baseDiscountPct: 25,
  maxDiscountPct: 70
}

const urgencyBonus = (hoursUntilStart: number): number => {
  if (hoursUntilStart <= 3) return 25
  if (hoursUntilStart <= 6) return 20
  if (hoursUntilStart <= 12) return 15
  if (hoursUntilStart <= 24) return 10
  if (hoursUntilStart <= 48) return 5
  return 0
}

const emptinessBonus = (capacity: number | null, seatsLeft: number | null): number => {
  if (capacity === null || seatsLeft === null || capacity <= 0) return 0
  const emptyRatio = seatsLeft / capacity
  if (emptyRatio >= 0.75) return 20
  if (emptyRatio >= 0.5) return 15
  if (emptyRatio >= 0.25) return 8
  return 0
}

export const discountPct = (input: PricingInput, options: PricingOptions = defaultPricingOptions): number =>
  Math.min(
    options.maxDiscountPct,
    options.baseDiscountPct + urgencyBonus(input.hoursUntilStart) + emptinessBonus(input.capacity, input.seatsLeft)
  )

export const pointsForCents = (cents: number, options: PricingOptions = defaultPricingOptions): number =>
  Math.round((cents / 100) * options.pointsPerDollar)

export const quote = (input: PricingInput, options: PricingOptions = defaultPricingOptions): Quote => {
  if (input.listPriceCents <= 0) {
    return { openSeatPriceCents: 0, discountPct: 0, pointsPrice: 0 }
  }
  const pct = discountPct(input, options)
  const raw = input.listPriceCents * (1 - pct / 100)
  const openSeatPriceCents = Math.max(50, Math.round(raw / 50) * 50)
  return {
    openSeatPriceCents,
    discountPct: Math.round((1 - openSeatPriceCents / input.listPriceCents) * 100),
    pointsPrice: pointsForCents(openSeatPriceCents, options)
  }
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const wholeUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

export const formatDollars = (cents: number): string =>
  (cents % 100 === 0 ? wholeUsd : usd).format(cents / 100)
