import { useEffect, useState } from "react"

/**
 * The site's clock. It is the real clock everywhere except fixtures mode,
 * which may shift it so that the sample "tonight" is always early evening.
 */
let offsetMs = 0

export const nowMs = (): number => Date.now() + offsetMs

export const setClockOffset = (ms: number): void => {
  offsetMs = ms
}

/** Re-render on an interval and return the current time in epoch milliseconds. */
export const useNow = (intervalMs = 30_000): number => {
  const [value, setValue] = useState(nowMs)
  useEffect(() => {
    const id = window.setInterval(() => setValue(nowMs()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return value
}
