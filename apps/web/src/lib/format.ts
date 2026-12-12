const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const wholeDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
const exactDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

/** "2,800" */
export const number = (value: number): string => integer.format(value)

/** "2,800 pts" */
export const points = (value: number): string => `${integer.format(value)} pts`

/** "$28" when whole, "$28.50" otherwise. */
export const dollars = (cents: number): string =>
  cents % 100 === 0 ? wholeDollars.format(cents / 100) : exactDollars.format(cents / 100)

export const plural = (count: number, one: string, many = `${one}s`): string => `${integer.format(count)} ${count === 1 ? one : many}`

export const seatsLeft = (count: number): string => (count === 1 ? "1 seat left" : `${integer.format(count)} seats left`)

/** "Open seats" -> "open seats" helper for sentence starts. */
export const capitalize = (value: string): string => (value.length === 0 ? value : value[0]?.toUpperCase() + value.slice(1))

/** Split a comma separated field into trimmed, non-empty parts. */
export const splitList = (value: string): Array<string> =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
