"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import GlobeGL, { type GlobeMethods } from "react-globe.gl";
import { MeshPhongMaterial } from "three";

type CountryFeature = {
  properties: { code: string; name: string };
};

export type GlobeCountry = {
  code: string;
  slug: string;
  name: string;
  lat: number;
  lng: number;
};

// Route-map theme: the globe sits on a signage-blue panel. Countries you can
// explore are lit white, orange under the pointer; the rest stay faint.
const SPACE = "#123F7A";
const JADE = "#9CC3F0"; // atmosphere glow
const MIDNIGHT = "#2C5C99"; // ocean
const SOFT_GRAY = "#6B6E6B";
const LABEL_LIVE = "#C24E0C";

export default function Globe({
  available,
  onContextLost,
}: {
  available: GlobeCountry[];
  /** Called when the GPU drops the context, so the caller can fall back. */
  onContextLost?: () => void;
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods | null>(null);
  const [features, setFeatures] = useState<CountryFeature[]>([]);
  const [hovered, setHovered] = useState<CountryFeature | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  // Must be a real Material: react-globe.gl calls .dispose() on unmount.
  const globeMaterial = useMemo(
    () => new MeshPhongMaterial({ color: MIDNIGHT, opacity: 0.98, transparent: true }),
    [],
  );

  const slugByCode = useMemo(
    () => new Map(available.map((c) => [c.code, c.slug])),
    [available],
  );

  useEffect(() => {
    fetch("/geo/countries.geojson")
      .then((r) => r.json())
      .then((d) => setFeatures(d.features))
      .catch(() => setFeatures([]));
  }, []);

  // Globe needs explicit pixel dimensions; it cannot size itself from CSS.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  /**
   * A context can be lost after a good start — a driver reset, the tab starved
   * in the background, or the GPU process dying. Three.js does not recover on
   * its own, leaving a frozen canvas; tell the shell so it can show the links.
   */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const canvas = el.querySelector("canvas");
    if (!canvas) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      onContextLost?.();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [size.width, onContextLost]);

  // Open facing a country the user can actually explore, not the 0/0 default.
  const focusFirstCountry = useCallback(() => {
    const first = available[0];
    if (!first || !globeRef.current) return;
    globeRef.current.pointOfView({ lat: first.lat, lng: first.lng, altitude: 2.1 }, 0);
  }, [available]);

  const isAvailable = (f: CountryFeature) => slugByCode.has(f.properties.code);

  return (
    <div ref={wrapRef} className="relative h-full w-full">
      {size.width > 0 && (
        <GlobeGL
          ref={globeRef as never}
          onGlobeReady={focusFirstCountry}
          width={size.width}
          height={size.height}
          backgroundColor={SPACE}
          showAtmosphere
          atmosphereColor={JADE}
          atmosphereAltitude={0.18}
          showGlobe
          globeMaterial={globeMaterial}
          polygonsData={features}
          polygonCapColor={(f) => {
            const feat = f as CountryFeature;
            if (feat === hovered) return isAvailable(feat) ? "#F08A24" : "rgba(255,255,255,0.3)";
            return isAvailable(feat) ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.14)";
          }}
          polygonSideColor={() => "rgba(255,255,255,0.25)"}
          polygonStrokeColor={(f) =>
            isAvailable(f as CountryFeature) ? "#FFFFFF" : "rgba(255,255,255,0.22)"
          }
          polygonAltitude={(f) => (f === hovered ? 0.06 : 0.01)}
          onPolygonHover={(f) => setHovered((f as CountryFeature) ?? null)}
          onPolygonClick={(f) => {
            const slug = slugByCode.get((f as CountryFeature).properties.code);
            if (slug) router.push(`/country/${slug}`);
          }}
          polygonLabel={() => ""}
        />
      )}

      {hovered && (
        <div className="pointer-events-none absolute left-1/2 top-6 -translate-x-1/2 rounded-full border border-ink/10 bg-cream/95 px-5 py-2 shadow-sm">
          <span className="text-forest">{hovered.properties.name}</span>
          <span
            className="ml-3 text-xs"
            style={{ color: isAvailable(hovered) ? LABEL_LIVE : SOFT_GRAY }}
          >
            {isAvailable(hovered) ? "Explore →" : "Coming soon"}
          </span>
        </div>
      )}
    </div>
  );
}
