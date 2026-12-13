"use client";

import { useCallback, useEffect, useState } from "react";

/** What the owner decided on each schedule suggestion. Kept in the browser so Home and the Schedule page agree. */
export type Decision = "approved" | "skipped";
type Decisions = Record<string, Decision>;

const EVENT = "partner:schedule-plan";
const storageKey = (studioId: string) => `schedule-plan:${studioId}`;

function read(studioId: string): Decisions {
  try {
    const raw = window.localStorage.getItem(storageKey(studioId));
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    const out: Decisions = {};
    for (const [k, v] of Object.entries(parsed)) if (v === "approved" || v === "skipped") out[k] = v;
    return out;
  } catch {
    return {};
  }
}

export function useSchedulePlan(studioId: string) {
  const [decisions, setDecisions] = useState<Decisions>({});
  useEffect(() => {
    const sync = () => setDecisions(read(studioId));
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener("storage", sync); };
  }, [studioId]);
  const decide = useCallback((id: string, d: Decision) => {
    const next = { ...read(studioId), [id]: d };
    window.localStorage.setItem(storageKey(studioId), JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  }, [studioId]);
  return { decisions, decide };
}
