"use client";

import { useState } from "react";

/**
 * Optional "where was this?" — fills hidden lat/lng from the device, only when
 * the traveller asks. Nothing is read without the click.
 */
export default function LocationField() {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [status, setStatus] = useState<"idle" | "locating" | "denied" | "unavailable">("idle");

  function locate() {
    if (!("geolocation" in navigator)) return setStatus("unavailable");
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStatus("idle");
      },
      (err) => setStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <div className="text-sm">
      <input type="hidden" name="lat" value={coords?.lat ?? ""} />
      <input type="hidden" name="lng" value={coords?.lng ?? ""} />
      {coords ? (
        <p className="text-forest">
          Location added ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}){" "}
          <button type="button" onClick={() => setCoords(null)} className="text-xs text-neutral-500 hover:text-clay">
            remove
          </button>
        </p>
      ) : (
        <button
          type="button"
          onClick={locate}
          disabled={status === "locating"}
          className="rounded-full border border-ink/12 px-4 py-1.5 text-xs text-forest hover:border-clay disabled:opacity-60"
        >
          {status === "locating" ? "Finding you…" : "I'm here now — add my location"}
        </button>
      )}
      {status === "denied" && (
        <p className="mt-1 text-xs text-neutral-500">Location permission was declined — that&apos;s fine, the name is enough.</p>
      )}
      {status === "unavailable" && (
        <p className="mt-1 text-xs text-neutral-500">Couldn&apos;t get a location here.</p>
      )}
    </div>
  );
}
