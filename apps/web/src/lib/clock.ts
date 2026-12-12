import { useEffect, useState } from "react"

let offsetMs = 0

export const nowMs = (): number => Date.now() + offsetMs

export const setClockOffset = (ms: number): void => {
  offsetMs = ms
}

export const useNow = (intervalMs = 30_000): number => {
  const [value, setValue] = useState(nowMs)
  useEffect(() => {
    const id = window.setInterval(() => setValue(nowMs()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return value
}
