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
  /** Whole days the journey occupies; more than one for an overnight haul. */
  days: number;
};

export type PlannedDay = {
  day: number;
  cityName: string;
  places: PlannedPlace[];
  /** Set on the first day in a new city, when there was somewhere to come from. */
  travel?: TravelLeg;
  /** A day that exists only to get the traveller home. */
  isReturn?: boolean;
  /**
   * A day in this city with nothing scheduled, because the traveller asked for
   * more days than their chosen places need. Theirs to work, rest or explore.
   */
  free?: boolean;
  /** A short journey home tacked onto the last day rather than taking one. */
  returnLeg?: TravelLeg;
};

/** Where the traveller starts and ends, when they tell us. */
export type Origin = { name: string; lat: number; lng: number; elevationM?: number | null };

/** A point on the route. Elevation, when known, decides whether roads are hill roads. */
export type Waypoint = { lat: number; lng: number; elevationM?: number | null };

/**
 * What differs between countries for the same mode. Trains are the big one:
 * Indian Railways averages ~70 km/h door to door, while Shinkansen, Chinese
 * high-speed rail and Frecciarossa run Tokyo→Kyoto and Rome→Florence in two
 * hours or less. Costing those at Indian speeds made them full-day journeys.
 */
export type TravelProfile = { trainKmh: number };

const DEFAULT_PROFILE: TravelProfile = { trainKmh: 70 };

const PROFILES: Record<string, TravelProfile> = {
  // Effective averages including the winding approach, not top speeds.
  CN: { trainKmh: 200 },
  JP: { trainKmh: 200 },
  IT: { trainKmh: 150 },
  IN: DEFAULT_PROFILE,
};

/** Travel profile for an ISO 3166-1 alpha-2 country code. */
export function travelProfileFor(countryCode: string | null | undefined): TravelProfile {
  return (countryCode && PROFILES[countryCode.toUpperCase()]) || DEFAULT_PROFILE;
}

/**
 * A city at or above this height is hill country: its roads climb and wind.
 * Elevation replaced a latitude test (north of 30° = mountains) that was only
 * ever true of the Indian Himalaya — it made Rome→Florence a 13-hour mountain
 * drive and Tokyo→Kyoto two days by train, while missing Darjeeling, Gangtok
 * and Munnar entirely and calling Amritsar, on the Punjab plain, "high".
 */
export const HILL_ELEVATION_M = 1000;

function inHills(p: Waypoint) {
  return (p.elevationM ?? 0) >= HILL_ELEVATION_M;
}

/**
 * How the traveller crosses the distance. The same two cities are a different
 * journey by each: Delhi to Ladakh is 1.5 hours by air and several days by
 * motorbike — and on a bike the road *is* the trip, not a way to arrive.
 */
export type TravelMode = "flight" | "train" | "bus" | "car" | "bike";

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
  /** Where the journey began and ended, when stated. */
  origin?: Origin | null;
  /** How they travelled, when stated. */
  mode?: TravelMode | null;
  /**
   * AI-written notes explaining the plan, added after the trip is saved. Never
   * changes the plan itself; absent when AI is off or has not finished.
   */
  narrative?: import("@/modules/ai/validate").Narrative | null;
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

/**
 * Road speeds by mode, in km/h on the plains. Mountains slow every one of them,
 * and a bike is not slower than a car on tarmac — it is slower over a day,
 * because riding eight hours at altitude is not the same as sitting eight.
 */
const ROAD_KMH: Record<Exclude<TravelMode, "flight">, { plain: number; hill: number; perDay: number }> = {
  train: { plain: 70, hill: 40, perDay: 14 },
  bus: { plain: 55, hill: 28, perDay: 12 },
  car: { plain: 65, hill: 30, perDay: 11 },
  bike: { plain: 55, hill: 25, perDay: 8 },
};

export function travelEstimate(
  from: Waypoint,
  to: Waypoint,
  mode?: TravelMode | null,
  profile: TravelProfile = DEFAULT_PROFILE,
) {
  const straight = haversineKm(from, to);
  // Both ends in the hills means a mountain road the whole way. Testing either
  // end made Mumbai→Dharamshala a 2,500km Himalayan drive: 91 hours over nine
  // days, when the journey is a flight and a morning in a taxi.
  const mountainous = inHills(from) && inHills(to);

  // A road leg with one end in the hills runs on mountain road for its last
  // stretch whichever way it is travelled — Delhi→Leh is not an expressway run,
  // and coming back down takes just as long as going up.
  const climbs = !mountainous && inHills(from) !== inHills(to);
  const detour = mountainous ? 1.7 : climbs ? 1.5 : 1.3;
  const km = Math.round(straight * detour);

  // Flying, either because they said so or — with nothing said — because beyond
  // about 400km few people drive. What costs the traveller is the airport either
  // end rather than the distance between, plus the drive up to a hill town.
  //
  // KNOWN LIMIT of the *inferred* case: it assumes every city can be flown to,
  // and Kaza cannot — there is no airport in Spiti. Stating the mode is what
  // fixes that, which is why the planner asks.
  const flying = mode === "flight" || (!mode && straight > 400);
  if (flying) {
    const flightHours = 1.2 + straight / 700;
    // Transfers, check-in and the wait: roughly three hours around the flight.
    const approach = climbs ? 4 : 0;
    const hours = Math.round((flightHours + 3 + approach) * 10) / 10;
    return { km, hours, fullDay: hours > 6, days: hours > 14 ? 2 : 1 };
  }

  // On the road. Mountain roads crawl; the plains run on expressways. A leg that
  // climbs into the hills averages the two.
  const base = ROAD_KMH[(mode ?? "car") as Exclude<TravelMode, "flight">];
  // Fast rail runs on its own alignment, so only the plains speed changes; a
  // hill line is a hill line in any country.
  const road =
    mode === "train" ? { ...base, plain: Math.max(base.plain, profile.trainKmh) } : base;
  const kmh = mountainous
    ? road.hill
    : climbs
      ? (road.plain + road.hill) / 2
      : road.plain;
  const hours = Math.round((km / kmh) * 10) / 10;

  return {
    km,
    hours,
    // Anything over six hours door to door has taken the day.
    fullDay: hours > 6,
    // Nobody rides 25 hours without stopping, and a rider stops sooner than a
    // driver. Beyond a day's travelling the journey spans nights, and the plan
    // has to spend them.
    days: Math.max(1, Math.ceil(hours / road.perDay)),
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
  origin,
  mode,
  profile = DEFAULT_PROFILE,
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
    elevationM?: number | null;
  }[];
  /**
   * Where the journey begins and ends. A trip that drops the traveller in Kaza
   * and stops is not a plan — getting home is real time and real days. Optional
   * so trips planned before this keep working.
   */
  origin?: Origin | null;
  /** How they are travelling. Without it, mode is inferred from distance. */
  mode?: TravelMode | null;
  /** Country-specific speeds; defaults to Indian Railways. */
  profile?: TravelProfile;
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

  // Walk to the nearest unvisited city each time. Ordering by interest alone
  // sent people back and forth across a state between consecutive days.
  const coordOf = (c: (typeof picked)[number]) =>
    c.lat === undefined || c.lng === undefined
      ? null
      : { lat: c.lat, lng: c.lng, elevationM: c.elevationM ?? null };

  const visitable: typeof picked = [];
  const remaining = [...picked];

  // Start from whichever city is nearest the origin, so the trip runs outward
  // and back rather than crossing the region to reach its first stop. Without
  // an origin, lead with the best-matching city — it is why they are going.
  if (origin) {
    let nearest = 0;
    let nearestKm = Infinity;
    remaining.forEach((c, i) => {
      const to = coordOf(c);
      const km = to ? travelEstimate(origin, to, mode, profile).km : Infinity;
      if (km < nearestKm) {
        nearestKm = km;
        nearest = i;
      }
    });
    visitable.push(remaining.splice(nearest, 1)[0]);
    // Nearest-neighbour from here would end at the furthest city and face a
    // long haul home. Ending near where the next-nearest lies keeps the trip a
    // loop rather than an out-and-back with a punishing final leg.
  } else {
    visitable.push(remaining.shift() as (typeof picked)[number]);
  }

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
      const km = to ? travelEstimate(from, to, mode, profile).km : Infinity;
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
      if (!from || !to) continue;
      const leg = travelEstimate(from, to, mode, profile);
      if (leg.fullDay) n += leg.days;
    }
    return n;
  };
  // The journey in and the journey home are days too.
  const originLegDays = (list: typeof visitable) => {
    if (!origin || list.length === 0) return 0;
    const first = coordOf(list[0]);
    const last = coordOf(list[list.length - 1]);
    let n = 0;
    if (first) {
      const inbound = travelEstimate(origin, first, mode, profile);
      if (inbound.fullDay) n += inbound.days;
    }
    if (last) {
      const home = travelEstimate(last, origin, mode, profile);
      if (home.fullDay) n += home.days;
    }
    return n;
  };
  const travelDays = countTravelDays(visitable) + originLegDays(visitable);

  // Travel days come out of the requested budget: a traveller who asks for two
  // days gets two, one of which may be spent entirely on the road.
  let spare = days - visitable.length - travelDays;
  while (spare < 0 && visitable.length > 1) {
    // Drop the least relevant city rather than overrun the days asked for.
    const dropped = visitable.pop() as (typeof visitable)[number];
    allocation.delete(dropped.citySlug);
    spare = days - visitable.length - countTravelDays(visitable) - originLegDays(visitable);
  }
  // First spread the chosen places out, up to a day each.
  for (let i = 0; spare > 0; i = (i + 1) % visitable.length) {
    const city = visitable[i];
    const used = allocation.get(city.citySlug) ?? 0;
    if (used < city.ranked.length) {
      allocation.set(city.citySlug, used + 1);
      spare--;
    } else if (visitable.every((c) => (allocation.get(c.citySlug) ?? 0) >= c.ranked.length)) {
      break;
    }
  }
  // Days left over are still the traveller's: how long a trip lasts is their
  // decision, not a function of how many places they ticked. Two places and a
  // week in Himachal means a week in Himachal — this used to return a two-day
  // trip and blame the data for the rest. The extra days become free days,
  // given first to the cities that best match what they came for.
  // Each extra day goes to the city with the highest relevance per extra day
  // it already has (D'Hondt): equal matches alternate, a far better match
  // takes most of them. Ties keep route order.
  const extra = new Map<string, number>();
  while (spare > 0) {
    let best = visitable[0];
    let bestScore = -Infinity;
    for (const c of visitable) {
      const score = Math.max(1, c.relevance) / ((extra.get(c.citySlug) ?? 0) + 1);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    extra.set(best.citySlug, (extra.get(best.citySlug) ?? 0) + 1);
    allocation.set(best.citySlug, (allocation.get(best.citySlug) ?? 0) + 1);
    spare--;
  }

  const plan: PlannedDay[] = [];
  let dayNumber = 1;

  for (const [cityIndex, city] of visitable.entries()) {
    const cityDays = allocation.get(city.citySlug) ?? 1;
    const queue = [...city.ranked];

    // What it costs to get here: from the previous stop, or from the origin on
    // the first one, so the plan opens with the journey in.
    const previous = cityIndex > 0 ? visitable[cityIndex - 1] : null;
    const from = previous ? coordOf(previous) : (origin ?? null);
    const fromName = previous ? previous.cityName : origin?.name;
    const to = coordOf(city);
    const leg =
      from && to && fromName
        ? { ...travelEstimate(from, to, mode, profile), fromCityName: fromName, toCityName: city.cityName }
        : null;

    // A journey over six hours is the whole day, taken before any sightseeing
    // here begins — its own day, not one of this city's.
    if (leg?.fullDay) {
      // A haul that spans nights gets a day per night on the road.
      for (let t = 0; t < leg.days; t++) {
        plan.push({
          day: dayNumber++,
          cityName: city.cityName,
          places: [],
          travel: leg,
        });
      }
    }

    for (let d = 0; d < cityDays; d++) {
      // A shorter journey lands on the first day here and eats into it.
      const arriving = d === 0 && leg !== null && !leg.fullDay;
      if (queue.length === 0) {
        // Everything chosen here is seen; the rest of the stay is theirs.
        plan.push({
          day: dayNumber++,
          cityName: city.cityName,
          places: [],
          free: true,
          ...(arriving ? { travel: leg as TravelLeg } : {}),
        });
        continue;
      }
      const places: PlannedPlace[] = [];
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

  // Getting home. Costed like any other leg, and a day of its own when it is a
  // full day's travel — a plan that leaves the traveller in Kaza is not a plan.
  const lastCity = visitable[visitable.length - 1];
  const lastCoord = lastCity ? coordOf(lastCity) : null;
  if (origin && lastCoord && plan.length > 0) {
    const home = {
      ...travelEstimate(lastCoord, origin, mode, profile),
      fromCityName: lastCity.cityName,
      toCityName: origin.name,
    };
    if (home.fullDay) {
      for (let t = 0; t < home.days; t++) {
        plan.push({
          day: dayNumber++,
          cityName: origin.name,
          places: [],
          travel: home,
          isReturn: true,
        });
      }
    } else {
      // A short hop home rides the last day rather than claiming one.
      const finalDay = plan[plan.length - 1];
      finalDay.returnLeg = home;
    }
  }

  return {
    days: plan,
    unfilledDays: Math.max(0, days - plan.length),
    origin: origin ?? null,
    mode: mode ?? null,
  };
}
