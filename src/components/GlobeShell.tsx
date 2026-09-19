"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { GlobeCountry } from "./Globe";

// Three.js touches window/document, so the globe must never render on the server.
const Globe = dynamic(() => import("./Globe"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center">
      <p className="animate-pulse text-sm text-neutral-600">Loading the world…</p>
    </div>
  ),
});

/**
 * Whether this browser can actually give Three.js a context. Plenty cannot:
 * GPU access disabled by policy, a headless or sandboxed Chrome, a blocklisted
 * driver, or software rendering turned off. Three.js only reports that as a
 * console error after it has already failed, by which point the page is blank.
 */
function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")),
    );
  } catch {
    // Some browsers throw rather than return null when WebGL is blocked.
    return false;
  }
}

export default function GlobeShell({ available }: { available: GlobeCountry[] }) {
  // null until probed, so nothing renders on the server or before the check.
  const [supported, setSupported] = useState<boolean | null>(null);
  // Lost mid-session is a different message from never available.
  const [lost, setLost] = useState(false);

  useEffect(() => {
    setSupported(hasWebGL());
  }, []);

  if (supported === null) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <p className="animate-pulse text-sm text-neutral-600">Loading the world…</p>
      </div>
    );
  }

  // No WebGL: offer the same countries as plain links rather than a blank
  // panel. This is the path the bottom nav already provides for keyboard users.
  if (!supported) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-5 px-4 text-center">
        <p className="max-w-[30ch] text-sm text-neutral-600">
          {lost
            ? "The 3D globe stopped — your browser dropped its graphics context. Everything still works; pick a country to explore."
            : "The 3D globe needs WebGL, which this browser has turned off. Everything still works — pick a country to explore."}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {available.map((c) => (
            <Link
              key={c.code}
              href={`/country/${c.slug}`}
              className="rounded-full border border-forest/25 bg-cream px-5 py-2 font-display text-sm text-forest shadow-sm transition hover:bg-surface"
            >
              {c.name}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <Globe
      available={available}
      onContextLost={() => {
        setLost(true);
        setSupported(false);
      }}
    />
  );
}
