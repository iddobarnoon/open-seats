// Shared time and money helpers (safe for server and client).

/** Value of one Bilt point in a locked Open Seats price, in USD. 2,800 pts = $35. */
export const POINT_VALUE_USD = 0.0125;

const TZ = "America/New_York";

/** Offset of New York from UTC, in hours, at the given instant (e.g. -5 or -4). */
function nyOffsetHours(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value; // "GMT-5"
  const m = parts?.match(/GMT([+-]\d+)/);
  return m ? Number(m[1]) : -5;
}

/** A Date for y-m-d hour:00 New York local time. Month is 0-based. */
export function nyDate(y: number, m: number, d: number, hour: number): Date {
  const guess = new Date(Date.UTC(y, m, d, hour));
  const off = nyOffsetHours(guess);
  return new Date(Date.UTC(y, m, d, hour - off));
}

/** Calendar parts of an instant in New York time. */
export function nyParts(at: Date) {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h23", weekday: "short",
  }).formatToParts(at);
  const get = (t: string) => f.find((p) => p.type === t)?.value ?? "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    y: Number(get("year")), m: Number(get("month")) - 1, d: Number(get("day")),
    hour: Number(get("hour")), minute: Number(get("minute")), dow: days.indexOf(get("weekday")),
  };
}

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function hourLabel(h: number, minute = 0) {
  const ap = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}${minute ? ":" + String(minute).padStart(2, "0") : ""}${ap}`;
}

/** "Tonight 7pm", "Tomorrow 7pm", "Thursday 7pm" relative to now, New York time. */
export function whenLabel(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const a = nyParts(at);
  const n = nyParts(now);
  const dayDiff = Math.round((Date.UTC(a.y, a.m, a.d) - Date.UTC(n.y, n.m, n.d)) / 86400000);
  const time = hourLabel(a.hour, a.minute);
  if (dayDiff === 0) return a.hour >= 17 ? `Tonight ${time}` : `Today ${time}`;
  if (dayDiff === 1) return `Tomorrow ${time}`;
  if (dayDiff > 1 && dayDiff < 7) return `${DAY_NAMES[a.dow]} ${time}`;
  return at.toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" }) + ` ${time}`;
}

export const usd = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 === 0 ? 0 : 2 });
export const pts = (n: number) => `${Math.round(n).toLocaleString("en-US")} pts`;

export function pointsToUsd(points: number) {
  return Math.round(points * POINT_VALUE_USD * 100) / 100;
}
