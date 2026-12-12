"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Plane from "./Plane";

/**
 * A plane crossing a route line along the top of the screen from the moment a
 * link is clicked until the next page arrives — so a page that takes a few
 * seconds to plan a route or fetch photos never looks like a dead click.
 */
export default function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [active, setActive] = useState(false);
  const safety = useRef<number | undefined>(undefined);

  // A new URL means the page arrived.
  useEffect(() => {
    setActive(false);
    window.clearTimeout(safety.current);
  }, [pathname, search]);

  useEffect(() => {
    const start = () => {
      setActive(true);
      window.clearTimeout(safety.current);
      // Never leave it flying forever if a navigation is cancelled.
      safety.current = window.setTimeout(() => setActive(false), 20_000);
    };

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href) return;
      if ((a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // Same page, or only a jump to an anchor on it: nothing to wait for.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      start();
    };

    document.addEventListener("click", onClick, true);
    window.addEventListener("pageshow", () => setActive(false));
    return () => {
      document.removeEventListener("click", onClick, true);
      window.clearTimeout(safety.current);
    };
  }, []);

  if (!active) return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading the next page"
      className="nav-progress pointer-events-none fixed inset-x-0 top-0 z-[100] h-6 print:hidden"
    >
      <div className="absolute inset-x-0 top-[10px] h-[3px] bg-forest/15" />
      <div className="nav-progress-trail absolute left-0 top-[10px] h-[3px] bg-forest" />
      <Plane size={22} className="nav-progress-plane absolute top-0 text-clay drop-shadow" />
    </div>
  );
}
