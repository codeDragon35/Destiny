import type { Interest, TravelMode } from "./planner";

/**
 * Values that pre-fill the planner form. Arrive from the URL — the guide's
 * refinement chips, or the free-text interpreter — so every field is treated as
 * untrusted and validated here, in one place, before the form sees it.
 */
export type PlanPrefill = {
  days: number | null;
  origin: string | null;
  startDate: string | null;
  budget: number | null;
  interests: Interest[];
  dietary: string | null;
  mode: TravelMode | null;
};

const INTERESTS: Interest[] = ["nature", "culture", "food", "hidden_gem"];
const MODES: TravelMode[] = ["flight", "train", "bus", "car", "bike"];

export const EMPTY_PREFILL: PlanPrefill = {
  days: null,
  origin: null,
  startDate: null,
  budget: null,
  interests: [],
  dietary: null,
  mode: null,
};

type Raw = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function cleanText(v: unknown, max: number) {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim() : "";
  return s ? s.slice(0, max) : null;
}

/** Validates a partial prefill from any source. Unknown or malformed values become empty. */
export function sanitizePrefill(input: {
  days?: unknown;
  origin?: unknown;
  startDate?: unknown;
  budget?: unknown;
  interests?: unknown;
  dietary?: unknown;
  mode?: unknown;
}): PlanPrefill {
  const days = Number(input.days);
  const budget = Number(input.budget);
  const date = typeof input.startDate === "string" ? input.startDate : "";
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`));
  const interests = (Array.isArray(input.interests) ? input.interests : [input.interests])
    .flatMap((v) => (typeof v === "string" ? v.split(",") : []))
    .map((v) => v.trim())
    .filter((v): v is Interest => INTERESTS.includes(v as Interest));

  return {
    days: Number.isInteger(days) && days >= 1 && days <= 30 ? days : null,
    origin: cleanText(input.origin, 80),
    startDate: validDate ? date : null,
    budget: Number.isFinite(budget) && budget > 0 && budget <= 100_000_000 ? Math.round(budget) : null,
    interests: [...new Set(interests)],
    dietary: cleanText(input.dietary, 120),
    mode: MODES.includes(input.mode as TravelMode) ? (input.mode as TravelMode) : null,
  };
}

/** Reads a prefill from Next.js search params. */
export function prefillFromSearchParams(params: Raw): PlanPrefill {
  return sanitizePrefill({
    days: first(params.days),
    origin: first(params.origin),
    startDate: first(params.start),
    budget: first(params.budget),
    interests: params.interests,
    dietary: first(params.dietary),
    mode: first(params.mode),
  });
}

/** Encodes a prefill as a query string, omitting empty fields. */
export function prefillToQuery(p: PlanPrefill): string {
  const q = new URLSearchParams();
  if (p.days) q.set("days", String(p.days));
  if (p.origin) q.set("origin", p.origin);
  if (p.startDate) q.set("start", p.startDate);
  if (p.budget) q.set("budget", String(p.budget));
  if (p.interests.length > 0) q.set("interests", p.interests.join(","));
  if (p.dietary) q.set("dietary", p.dietary);
  if (p.mode) q.set("mode", p.mode);
  return q.toString();
}
