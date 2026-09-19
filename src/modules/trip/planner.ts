import type { Place } from "@/modules/destination/queries";

export type Interest = "nature" | "culture" | "food" | "hidden_gem";

export type PlannedPlace = Place & { cityName: string; citySlug: string };

/** Getting from the previous city to this one. */
export type TravelLeg = {
  fromCityName: string;
  toCityName: string;
  km: number;
  hours: number;
  /** True when the leg eats the whole day, leaving no time to sightsee. */
  fullDay: boolean;
};

export type PlannedDay = {
  day: number;
  cityName: string;
  places: PlannedPlace[];
  /** Set on the first day in a new city, when there was somewhere to come from. */
  travel?: TravelLeg;
};

export type TripPlan = {
  days: PlannedDay[];
  /** Days the user asked for that the seeded places cannot fill. */
  unfilledDays: number;
  /**
   * The smallest number of days that fits every chosen place, when that is more
   * than was asked for. Lets the itinerary say "this trip needs 5 days" rather
   * than only that something did not fit. Null when the day count is not the
   * problem; absent on trips planned before this existed.
   */
  daysNeeded?: number | null;
};

/** A comfortable day of sightseeing before travel and meals are counted. */
const MINUTES_PER_DAY = 480;
const DEFAULT_VISIT_MINUTES = 120;

/**
 * Travel between cities is real time and has to come out of the day. Without
 * this the planner scheduled McLeod Ganj and Spiti Valley on consecutive days —
 * 350km apart over Kunzum Pass, which is a multi-day journey, not an overnight.
 *
 * Straight-line distance understates a mountain road badly, so the estimate
 * applies a detour factor and a slower speed the further north and higher the
 * route runs. It is deliberately pessimistic: overestimating a journey costs a
 * traveller an easy afternoon, underestimating strands them at a closed pass.
 */
const EARTH_RADIUS_KM = 6371;

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const toRad = (n: number) => (n * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function travelEstimate(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
) {
  const straight = haversineKm(from, to);
  // Roads wind; the Himalaya wind far more than the plains.
  const mountainous = Math.max(from.lat, to.lat) > 30 && straight > 60;
  const detour = mountainous ? 1.7 : 1.3;
  const km = Math.round(straight * detour);

  // Beyond about 400km nobody drives — the leg is flown, and what costs the
  // traveller is the airport either end rather than the distance between.
  if (!mountainous && straight > 400) {
    const flightHours = 1.2 + straight / 700;
    // Transfers, check-in and the wait: roughly three hours around the flight.
    const hours = Math.round((flightHours + 3) * 10) / 10;
    return { km, hours, fullDay: hours > 6 };
  }

  // Mountain roads crawl; the plains run on expressways.
  const kmh = mountainous ? 28 : 65;
  const hours = Math.round((km / kmh) * 10) / 10;

  return {
    km,
    hours,
    // Anything over six hours door to door has taken the day.
    fullDay: hours > 6,
  };
}

/**
 * The smallest number of days that fits every chosen place, found by asking the
 * planner itself rather than by a second estimate that could disagree with it.
 *
 * "Your trip needs 5 days, you asked for 2" is advice a traveller can act on;
 * "some places did not fit" leaves them guessing how many more to ask for.
 * Returns null when even the ceiling cannot fit them — the places themselves
 * are then the problem, not the day count.
 */
export function daysNeededFor(
  input: Parameters<typeof planTrip>[0],
  ceiling = 30,
): number | null {
  const wanted = new Set(
    input.placesByCity.flatMap((c) => c.places.map((p) => p.id)),
  );
  for (let d = input.days; d <= ceiling; d++) {
    const attempt = planTrip({ ...input, days: d });
    const got = new Set(attempt.days.flatMap((day) => day.places.map((p) => p.id)));
    if ([...wanted].every((id) => got.has(id))) return d;
  }
  return null;
}

function scoreFor(place: PlannedPlace, interests: Interest[]) {
  let score = 0;
  if (interests.includes(place.kind as Interest)) score += 10;
  // Hidden gems are the app's differentiator, so surface them above generic stops.
  if (place.kind === "hidden_gem") score += 3;
  if (place.kind === "attraction") score += 2;
  return score;
}

/**
 * Packs places into days, keeping each day within one city so travellers are not
 * bounced between cities mid-day. Cities are visited in descending order of how
 * well they match the stated interests, then reordered so the route does not
 * criss-cross the country, and travel time between them is charged to the day.
 */
export function planTrip({
  days,
  interests,
  placesByCity,
}: {
  days: number;
  interests: Interest[];
  placesByCity: {
    cityName: string;
    citySlug: string;
    places: Place[];
    /** Optional so existing callers keep working; without it travel is not costed. */
    lat?: number;
    lng?: number;
  }[];
}): TripPlan {
  const cities = placesByCity
    .map((c) => {
      const places: PlannedPlace[] = c.places.map((p) => ({
        ...p,
        cityName: c.cityName,
        citySlug: c.citySlug,
      }));
      const ranked = [...places].sort(
        (a, b) => scoreFor(b, interests) - scoreFor(a, interests),
      );
      const relevance = ranked.reduce((n, p) => n + scoreFor(p, interests), 0);
      return { ...c, ranked, relevance };
    })
    .filter((c) => c.ranked.length > 0)
    .sort((a, b) => b.relevance - a.relevance);

  if (cities.length === 0 || days < 1) return { days: [], unfilledDays: Math.max(0, days) };

  // Give every city at least one day, then hand spare days to the best matches.
  const allocation = new Map<string, number>();
  const picked = cities.slice(0, days);

  // Keep the best-matching city first — it is why the traveller is going — then
  // walk to the nearest unvisited city each time. Ordering by interest alone
  // sent people back and forth across a state between consecutive days.
  const coordOf = (c: (typeof picked)[number]) =>
    c.lat === undefined || c.lng === undefined ? null : { lat: c.lat, lng: c.lng };

  const visitable: typeof picked = [];
  const remaining = [...picked];
  visitable.push(remaining.shift() as (typeof picked)[number]);
  while (remaining.length > 0) {
    const from = coordOf(visitable[visitable.length - 1]);
    if (!from) {
      // No coordinates: fall back to the interest order rather than guessing.
      visitable.push(...remaining.splice(0));
      break;
    }
    let bestIndex = 0;
    let bestKm = Infinity;
    remaining.forEach((candidate, i) => {
      const to = coordOf(candidate);
      const km = to ? travelEstimate(from, to).km : Infinity;
      if (km < bestKm) {
        bestKm = km;
        bestIndex = i;
      }
    });
    visitable.push(remaining.splice(bestIndex, 1)[0]);
  }

  for (const c of visitable) allocation.set(c.citySlug, 1);

  // A full-day journey needs a day of its own. Without counting it here, the
  // arriving city spends its only allotted day on the road and its places are
  // never scheduled — adding more days did not help, which made the shortfall
  // impossible for a traveller to act on.
  const countTravelDays = (list: typeof visitable) => {
    let n = 0;
    for (let i = 1; i < list.length; i++) {
      const from = coordOf(list[i - 1]);
      const to = coordOf(list[i]);
      if (from && to && travelEstimate(from, to).fullDay) n++;
    }
    return n;
  };
  const travelDays = countTravelDays(visitable);

  // Travel days come out of the requested budget: a traveller who asks for two
  // days gets two, one of which may be spent entirely on the road.
  let spare = days - visitable.length - travelDays;
  while (spare < 0 && visitable.length > 1) {
    // Drop the least relevant city rather than overrun the days asked for.
    const dropped = visitable.pop() as (typeof visitable)[number];
    allocation.delete(dropped.citySlug);
    spare = days - visitable.length - countTravelDays(visitable);
  }
  for (let i = 0; spare > 0; i = (i + 1) % visitable.length) {
    const city = visitable[i];
    const used = allocation.get(city.citySlug) ?? 0;
    // Never allocate more days than a city has places to fill.
    if (used < city.ranked.length) {
      allocation.set(city.citySlug, used + 1);
      spare--;
    } else if (visitable.every((c) => (allocation.get(c.citySlug) ?? 0) >= c.ranked.length)) {
      break;
    }
  }

  const plan: PlannedDay[] = [];
  let dayNumber = 1;

  for (const [cityIndex, city] of visitable.entries()) {
    const cityDays = allocation.get(city.citySlug) ?? 1;
    const queue = [...city.ranked];

    // What it costs to get here from the previous stop.
    const previous = cityIndex > 0 ? visitable[cityIndex - 1] : null;
    const from = previous ? coordOf(previous) : null;
    const to = coordOf(city);
    const leg =
      previous && from && to
        ? { ...travelEstimate(from, to), fromCityName: previous.cityName, toCityName: city.cityName }
        : null;

    // A journey over six hours is the whole day, taken before any sightseeing
    // here begins — its own day, not one of this city's.
    if (leg?.fullDay) {
      plan.push({
        day: dayNumber++,
        cityName: city.cityName,
        places: [],
        travel: leg,
      });
    }

    for (let d = 0; d < cityDays && queue.length > 0; d++) {
      const places: PlannedPlace[] = [];
      // A shorter journey lands on the first day here and eats into it.
      const arriving = d === 0 && leg !== null && !leg.fullDay;
      let minutes = arriving ? Math.round(leg.hours * 60) : 0;
      // Leave the tail of the queue for this city's remaining days.
      const isLastDayHere = d === cityDays - 1;

      while (queue.length > 0) {
        const next = queue[0];
        const cost = next.visitMinutes ?? DEFAULT_VISIT_MINUTES;
        if (places.length > 0 && minutes + cost > MINUTES_PER_DAY) break;
        places.push(queue.shift() as PlannedPlace);
        minutes += cost;
        if (!isLastDayHere && places.length >= Math.ceil(city.ranked.length / cityDays)) break;
      }

      plan.push({
        day: dayNumber++,
        cityName: city.cityName,
        places,
        ...(arriving ? { travel: leg as TravelLeg } : {}),
      });
    }
  }

  return { days: plan, unfilledDays: Math.max(0, days - plan.length) };
}
