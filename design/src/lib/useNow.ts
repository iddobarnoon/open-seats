"use client";

import { useEffect, useState } from "react";

/* The current time, read in the browser after the page loads (this Next prerenders pages and won't evaluate
   `new Date()` there). Null until then; ticks once a minute. */
export function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first read happens after mount on purpose
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
