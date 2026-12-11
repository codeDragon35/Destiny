import { describe, expect, it } from "vitest";
import { dateOfTripDay, toForecasts, weatherLabel } from "./forecast";

describe("weatherLabel", () => {
  it("maps WMO codes", () => {
    expect(weatherLabel(0)).toBe("Clear");
    expect(weatherLabel(63)).toBe("Rain");
    expect(weatherLabel(85)).toBe("Snow showers");
    expect(weatherLabel(96)).toBe("Thunderstorm");
  });
});

describe("toForecasts", () => {
  it("rounds temperatures and flags weather worth planning around", () => {
    const [kaza, delhi] = toForecasts({
      time: ["2026-12-11", "2026-12-12"],
      weather_code: [85, 0],
      temperature_2m_max: [-0.8, 24.4],
      temperature_2m_min: [-8.7, 9.6],
      precipitation_probability_max: [100, null],
    });
    expect(kaza).toMatchObject({ label: "Snow showers", max: -1, min: -9, rainChance: 100 });
    expect(kaza.warning).toMatch(/Snow/);
    expect(delhi.warning).toBeNull();
    expect(delhi.rainChance).toBeNull();
  });
});

describe("dateOfTripDay", () => {
  it("counts from the start date, across a month end", () => {
    expect(dateOfTripDay("2027-01-30", 1)).toBe("2027-01-30");
    expect(dateOfTripDay("2027-01-30", 3)).toBe("2027-02-01");
    expect(dateOfTripDay(null, 2)).toBeNull();
  });
});
