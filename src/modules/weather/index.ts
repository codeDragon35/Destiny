import "server-only";
import { cacheGet, cacheSet } from "@/modules/media/cache";
import { toForecasts, type DailyForecast, type OpenMeteoDaily } from "./forecast";

/**
 * Up to 16 days of forecast for a point, from Open-Meteo — free, no API key.
 * Only coordinates leave the server. Cached for an hour per ~1km cell; any
 * failure returns null and the page simply shows no forecast.
 */
export async function forecastFor(lat: number, lng: number): Promise<DailyForecast[] | null> {
  const key = `wx:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = await cacheGet(key);
  if (cached) {
    try {
      return JSON.parse(cached) as DailyForecast[];
    } catch {
      // Fall through and refetch.
    }
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", lat.toFixed(2));
  url.searchParams.set("longitude", lng.toFixed(2));
  url.searchParams.set(
    "daily",
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  );
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "16");

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!res.ok) return null;
    const body = (await res.json()) as { daily?: OpenMeteoDaily };
    if (!body.daily?.time) return null;
    const forecasts = toForecasts(body.daily);
    await cacheSet(key, JSON.stringify(forecasts), 60 * 60);
    return forecasts;
  } catch {
    return null;
  }
}
