"use client";
import { useEffect, useState } from 'react';

// True only once `active` has stayed true for `delayMs`. Loading screens and busy dots use it
// so a quick load or save never flashes an indicator: under half a second, nothing is shown.
export const LOADING_DELAY_MS = 500;

export function useDelayed(active, delayMs = LOADING_DELAY_MS) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) { setShown(false); return undefined; }
    const timer = window.setTimeout(() => setShown(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);
  return active && shown;
}
