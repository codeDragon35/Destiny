"use client";

import { useEffect } from "react";

/**
 * Registers the offline service worker in production builds. In development it
 * would serve stale JavaScript chunks across hot reloads, so there it removes
 * any worker left behind by a production run on the same origin.
 */
export default function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Offline support is an enhancement; the app works without it.
      });
    } else {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => regs.forEach((r) => void r.unregister()));
    }
  }, []);
  return null;
}
