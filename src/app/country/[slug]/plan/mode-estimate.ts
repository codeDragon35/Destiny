"use server";

import {
  planTrip,
  daysNeededFor,
  travelProfileFor,
  type Interest,
  type TravelMode,
} from "@/modules/trip/planner";
import {
  getCountryBySlug,
  listCitiesForCountry,
  listPlacesForCity,
  listOriginChoices,
} from "@/modules/destination/queries";

export type ModeEstimate = { mode: TravelMode; days: number | null };

/**
 * Days each way of travelling would need for the same set of places, so the
 * traveller can compare before committing. Computed server-side from the same
 * planner the itinerary uses — a second estimate would drift from the plan.
 */
export async function estimateModes(
  countrySlug: string,
  placeIds: string[],
  originName: string,
  interests: Interest[],
): Promise<ModeEstimate[]> {
  const country = await getCountryBySlug(countrySlug);
  if (!country || placeIds.length === 0) return [];

  const wanted = new Set(placeIds);
  const cities = await listCitiesForCountry(country.id);
  const placesByCity = (
    await Promise.all(
      cities.map(async (c) => ({
        cityName: c.name,
        citySlug: c.slug,
        lat: c.lat,
        lng: c.lng,
        elevationM: c.elevationM,
        places: (await listPlacesForCity(c.id)).filter((p) => wanted.has(p.id)),
      })),
    )
  ).filter((c) => c.places.length > 0);

  if (placesByCity.length === 0) return [];

  const originCity = originName
    ? (await listOriginChoices(country.id)).find(
        (c) => c.name.toLowerCase() === originName.trim().toLowerCase(),
      )
    : undefined;
  const origin = originCity
    ? {
          name: originCity.name,
          lat: originCity.lat,
          lng: originCity.lng,
          elevationM: originCity.elevationM,
        }
    : null;

  const modes: TravelMode[] = ["flight", "train", "bus", "car", "bike"];
  return modes.map((mode) => {
    // Start from one day and let the planner say how many it really takes.
    const input = {
      days: 1,
      interests: interests.length > 0 ? interests : (["culture"] as Interest[]),
      placesByCity,
      origin,
      mode,
      profile: travelProfileFor(country.code),
    };
    const needed = daysNeededFor(input);
    // A mode that cannot fit the trip inside the ceiling reports null rather
    // than a number we would be making up.
    if (needed !== null) return { mode, days: needed };
    return { mode, days: planTrip({ ...input, days: 30 }).days.length || null };
  });
}
