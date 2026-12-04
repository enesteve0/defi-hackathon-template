"use client";

import { useSyncExternalStore } from "react";

/** Re-render on each wall-clock second boundary, so a countdown never skips. */
function subscribe(onTick: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    timer = setTimeout(() => {
      onTick();
      schedule();
    }, 1000 - (Date.now() % 1000) + 5);
  };
  schedule();
  return () => clearTimeout(timer);
}

const getSnapshot = () => Math.floor(Date.now() / 1000);
const getServerSnapshot = () => null;

/**
 * The current Unix time in seconds, or `null` on the server and during
 * hydration. Anything derived from "now" must render a neutral state for
 * `null`: the prerendered HTML is the same for every visitor.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
