import type { CSSProperties } from "react"
import "./choice-range.css"

type Props = {
  value: number | null
  min: number
  max: number
  step?: number
  label: string
  className: string
  onChange: (value: number) => void
}

/** A range has no native empty state. Keep the track available until a value is chosen. */
export function ChoiceRange({ value, min, max, step = 1, label, className, onChange }: Props) {
  const position = `${100 * ((value ?? min) - min) / (max - min)}%`
  return (
    <input type="range" min={min} max={max} step={step} value={value ?? min}
      aria-label={label} aria-valuetext={value === null ? "No value chosen" : undefined}
      data-unchosen={value === null || undefined} className={className}
      style={{ "--p": position, "--pct": position } as CSSProperties}
      onChange={event => onChange(event.currentTarget.valueAsNumber)}
      onClick={event => onChange(event.currentTarget.valueAsNumber)}
      onKeyDown={event => {
        if (value === null && ["Home", "ArrowLeft", "ArrowDown"].includes(event.key)) onChange(min)
      }} />
  )
}
