import { sanitizePrefill, type PlanPrefill } from "@/modules/trip/prefill";
import type { PlannedDay } from "@/modules/trip/planner";

/**
 * Model output is untrusted. Everything the AI layer returns passes through
 * these functions before the application uses it: the model proposes, the
 * application decides what is allowed. Kept free of the SDK so it is testable.
 */

export type InterpretedTrip = {
  prefill: PlanPrefill;
  /** A region the traveller named that we actually have; null otherwise. */
  regionSlug: string | null;
  /** One line echoing back what was understood, shown to the traveller. */
  understood: string;
};

const clip = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";

export function validateInterpretation(
  raw: {
    days?: unknown;
    origin?: unknown;
    startDate?: unknown;
    budget?: unknown;
    interests?: unknown;
    dietary?: unknown;
    mode?: unknown;
    regionSlug?: unknown;
    understood?: unknown;
  },
  known: { originNames: string[]; regionSlugs: string[] },
): InterpretedTrip {
  const prefill = sanitizePrefill(raw);

  // An origin the planner cannot place has no coordinates; keep only seeded
  // cities, using our spelling rather than the model's.
  const origin = prefill.origin
    ? (known.originNames.find((n) => n.toLowerCase() === prefill.origin!.toLowerCase()) ?? null)
    : null;

  const regionSlug =
    typeof raw.regionSlug === "string" && known.regionSlugs.includes(raw.regionSlug)
      ? raw.regionSlug
      : null;

  return {
    prefill: { ...prefill, origin },
    regionSlug,
    understood: clip(raw.understood, 240),
  };
}

export type Narrative = {
  overview: string;
  days: { day: number; note: string }[];
  food: { cityName: string; tip: string }[];
  /** Which model wrote it, shown beside the text so it is never mistaken for verified data. */
  model: string;
};

export function validateNarrative(
  raw: { overview?: unknown; days?: unknown; food?: unknown },
  plan: PlannedDay[],
  model: string,
): Narrative | null {
  const dayNumbers = new Set(plan.map((d) => d.day));
  const cityNames = new Set(plan.map((d) => d.cityName));

  const days = (Array.isArray(raw.days) ? raw.days : [])
    .map((d) => ({ day: Number(d?.day), note: clip(d?.note, 400) }))
    // Only days that exist in the plan, once each.
    .filter((d, i, all) => dayNumbers.has(d.day) && d.note && all.findIndex((x) => x.day === d.day) === i);

  const food = (Array.isArray(raw.food) ? raw.food : [])
    .map((f) => ({ cityName: clip(f?.cityName, 80), tip: clip(f?.tip, 400) }))
    .filter((f, i, all) => cityNames.has(f.cityName) && f.tip && all.findIndex((x) => x.cityName === f.cityName) === i);

  const overview = clip(raw.overview, 800);
  if (!overview && days.length === 0) return null;
  return { overview, days, food, model };
}
