/** Pure helpers for Open-Meteo daily forecasts. No network here, so they are testable. */

export type DailyForecast = {
  date: string;
  label: string;
  max: number;
  min: number;
  rainChance: number | null;
  /** Something a traveller should plan around: snow, storms, freezing, heat. */
  warning: string | null;
};

export type OpenMeteoDaily = {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_probability_max?: (number | null)[];
};

/** WMO weather interpretation codes, as Open-Meteo documents them. */
export function weatherLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code === 45 || code === 48) return "Fog";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rain";
  if (code >= 71 && code <= 77) return "Snow";
  if (code >= 80 && code <= 82) return "Showers";
  if (code === 85 || code === 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return "Mixed";
}

function warningFor(code: number, max: number, min: number): string | null {
  if (code >= 95) return "Thunderstorms forecast — keep exposed viewpoints and passes for another day.";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86)
    return "Snow forecast — mountain roads and passes may close.";
  if (min <= -10) return "Severe cold overnight — dress for it.";
  if (max >= 40) return "Extreme heat — sightsee early and late, rest at midday.";
  if (code === 65 || code === 82) return "Heavy rain — expect slow roads and slippery trails.";
  return null;
}

export function toForecasts(daily: OpenMeteoDaily): DailyForecast[] {
  return daily.time.map((date, i) => {
    const code = daily.weather_code[i];
    const max = Math.round(daily.temperature_2m_max[i]);
    const min = Math.round(daily.temperature_2m_min[i]);
    return {
      date,
      label: weatherLabel(code),
      max,
      min,
      rainChance: daily.precipitation_probability_max?.[i] ?? null,
      warning: warningFor(code, max, min),
    };
  });
}

/** The calendar date of a trip day, or null when the trip has no start date. */
export function dateOfTripDay(startDate: string | null, dayNumber: number): string | null {
  if (!startDate) return null;
  const t = Date.parse(`${startDate}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  return new Date(t + (dayNumber - 1) * 86_400_000).toISOString().slice(0, 10);
}
