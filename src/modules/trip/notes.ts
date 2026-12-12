import type { PlannedDay } from "./planner";
import { monthInRange } from "@/lib/months";

/**
 * Notes on a saved itinerary, built only from data the app holds — elevations,
 * travel legs, visit lengths, seasons, events and collectibles. No model writes
 * them, so they cannot invent a restaurant or a festival; every number shown
 * is one the planner or the seed data produced.
 *
 * They add what the day cards do not already say: the per-place "Better in"
 * warnings and collectibles stay where they are, and the overview only counts
 * them.
 */

/** Above this, acute mountain sickness is common; the usual advice is to ascend gradually. */
export const ALTITUDE_M = 2500;
const HILLS_M = 1000;

export type NotesInput = {
  days: PlannedDay[];
  /** Elevation by city name (the plan stores names), including the origin. */
  elevations: Map<string, number | null>;
  origin: string | null;
  startDate: string | null;
  bestMonths: Map<string, number[] | null>;
  events: Map<string, { name: string; startMonth: number; endMonth: number | null }[]>;
  collectibleCount: number;
};

export type TripNotes = {
  overview: string[];
  days: Map<number, string[]>;
};

const metres = (m: number) => `${m.toLocaleString("en-IN")} m`;
const hoursText = (h: number) => {
  const rounded = Math.round(h * 2) / 2;
  return `${rounded % 1 === 0 ? rounded : rounded.toFixed(1)} hour${rounded === 1 ? "" : "s"}`;
};

/** "5-hour", "4.7-hour" — the form before a noun, matching the leg's own figure. */
const hourAdjective = (h: number) => {
  const rounded = Math.round(h * 10) / 10;
  return `${rounded % 1 === 0 ? rounded : rounded.toFixed(1)}-hour`;
};

function monthOfDay(startDate: string | null, day: number): number | null {
  if (!startDate) return null;
  const t = Date.parse(`${startDate}T00:00:00Z`);
  return Number.isNaN(t) ? null : new Date(t + (day - 1) * 86_400_000).getUTCMonth() + 1;
}

export function buildTripNotes(input: NotesInput): TripNotes {
  const { days, elevations } = input;
  const notes = new Map<number, string[]>();
  const add = (day: number, text: string) => notes.set(day, [...(notes.get(day) ?? []), text]);
  const elevationOf = (city: string | null | undefined) => (city ? (elevations.get(city) ?? null) : null);

  let previousCity: string | null = input.origin;
  const seenCities = new Set<string>();

  for (const day of days) {
    const sightseeing = day.places.reduce((n, p) => n + (p.visitMinutes ?? 120), 0);
    const arriving = day.travel && !day.travel.fullDay ? day.travel.hours * 60 : 0;

    // Altitude, on the first day in a high city.
    if (!day.isReturn && !seenCities.has(day.cityName)) {
      const here = elevationOf(day.cityName);
      const before = elevationOf(previousCity);
      if (here !== null && here >= ALTITUDE_M) {
        const gain = before !== null && here - before >= 1500 ? ` — ${metres(here - before)} higher than ${previousCity}` : "";
        add(
          day.day,
          `${day.cityName} sits at ${metres(here)}${gain}. Altitude sickness is common above ${metres(ALTITUDE_M)}: keep your first day here easy and drink plenty of water.`,
        );
      }
    }

    if (day.travel?.fullDay && !day.isReturn) {
      const from = elevationOf(day.travel.fromCityName);
      const to = elevationOf(day.travel.toCityName);
      if ((from ?? 0) >= HILLS_M || (to ?? 0) >= HILLS_M) {
        add(day.day, "Mountain roads: set off at first light. Weather and landslides can add hours, so don't plan anything for the evening.");
      }
    } else if (arriving >= 120 && day.places.length > 0) {
      add(
        day.day,
        `The ${hourAdjective(day.travel!.hours)} journey from ${day.travel!.fromCityName} takes the morning; sightseeing starts once you arrive.`,
      );
    }

    const busy = sightseeing + arriving;
    if (day.places.length >= 2 && busy >= 420) {
      add(day.day, `A full day — about ${hoursText(busy / 60)} of sightseeing and travel. Start early.`);
    } else if (day.places.length > 0 && !day.travel && busy <= 180 && days.length > 1) {
      add(day.day, "A light day — time to wander, rest, or linger somewhere you liked.");
    }

    if (day.returnLeg) {
      add(
        day.day,
        `The journey home to ${day.returnLeg.toCityName} takes about ${hoursText(day.returnLeg.hours)} — leave time for it after the last stop.`,
      );
    }

    if (day.places.length > 0 || day.travel) {
      seenCities.add(day.cityName);
      previousCity = day.isReturn ? previousCity : day.cityName;
    }
  }

  // Overview: the shape of the trip, then what to know about it.
  const overview: string[] = [];
  const route: string[] = [];
  for (const d of days) {
    if (d.isReturn) continue;
    if (route[route.length - 1] !== d.cityName) route.push(d.cityName);
  }
  if (route.length > 0) {
    const ends = input.origin ? `, starting and ending in ${input.origin}` : "";
    overview.push(
      `${days.length} day${days.length === 1 ? "" : "s"}: ${route.join(" → ")}${ends}.`,
    );
  }

  const freeDays = days.filter((d) => d.free).length;
  if (freeDays > 0) {
    overview.push(
      `${freeDays} free day${freeDays === 1 ? "" : "s"} with nothing scheduled — to work, rest, or explore nearby.`,
    );
  }

  const travelDays = days.filter((d) => d.travel?.fullDay).length;
  if (travelDays > 0) {
    overview.push(
      `${travelDays} of them ${travelDays === 1 ? "is" : "are"} spent on the road, which is the price of ${route.length > 1 ? "covering this much ground" : "getting there"}.`,
    );
  }

  const high = route
    .map((c) => ({ city: c, m: elevationOf(c) }))
    .filter((x): x is { city: string; m: number } => x.m !== null)
    .sort((a, b) => b.m - a.m)[0];
  if (high && high.m >= HILLS_M) {
    overview.push(`Highest stop: ${high.city} at ${metres(high.m)}.`);
  }

  const allPlaces = days.flatMap((d) => d.places.map((p) => ({ place: p, day: d.day })));
  if (input.startDate) {
    const offSeason = allPlaces.filter(({ place, day }) => {
      const best = input.bestMonths.get(place.id);
      const month = monthOfDay(input.startDate, day);
      return best && best.length > 0 && month !== null && !best.includes(month);
    }).length;
    if (offSeason > 0) {
      overview.push(
        `${offSeason} place${offSeason === 1 ? " is" : "s are"} better at another time of year — see the note under ${offSeason === 1 ? "it" : "each"}.`,
      );
    }
    const catchable = [
      ...new Set(
        allPlaces.flatMap(({ place, day }) => {
          const month = monthOfDay(input.startDate, day);
          return (input.events.get(place.id) ?? [])
            .filter((e) => month !== null && monthInRange(month, e.startMonth, e.endMonth))
            .map((e) => e.name);
        }),
      ),
    ];
    if (catchable.length > 0) {
      overview.push(`You'll be there for ${joinList(catchable)}.`);
    }
  } else if (allPlaces.some(({ place }) => (input.bestMonths.get(place.id) ?? []).length > 0)) {
    overview.push("Add a start date to check each place's season and any festivals on while you're there.");
  }

  if (input.collectibleCount > 0) {
    overview.push(
      `${input.collectibleCount} thing${input.collectibleCount === 1 ? "" : "s"} to collect along the way — marked ✦ under each place.`,
    );
  }

  return { overview, days: notes };
}

function joinList(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
