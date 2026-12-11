/** Validation for traveller-reported places. Pure, so it is testable. */

export type CandidateInput = {
  name: string;
  note: string | null;
  collectibleHint: string | null;
  lat: number | null;
  lng: number | null;
};

const text = (v: unknown, max: number) => {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim() : "";
  return s ? s.slice(0, max) : null;
};

export function parseCandidate(raw: {
  name: unknown;
  note: unknown;
  collectibleHint: unknown;
  lat: unknown;
  lng: unknown;
}): CandidateInput | null {
  const name = text(raw.name, 120);
  if (!name || name.length < 2) return null;

  const lat = raw.lat === "" || raw.lat == null ? NaN : Number(raw.lat);
  const lng = raw.lng === "" || raw.lng == null ? NaN : Number(raw.lng);
  // Both or neither, and on the planet. (0,0) is what a failed geolocation
  // often reports — in the Gulf of Guinea, never where a traveller stood.
  const located =
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0);

  return {
    name,
    note: text(raw.note, 1000),
    collectibleHint: text(raw.collectibleHint, 300),
    lat: located ? lat : null,
    lng: located ? lng : null,
  };
}

/** Moderators are named by email in ADMIN_EMAILS (comma-separated). */
export function isModerator(email: string | null | undefined, adminEmails: string | undefined) {
  if (!email || !adminEmails) return false;
  return adminEmails
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}
