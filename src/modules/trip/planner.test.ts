import { describe, expect, it } from "vitest";
import type { Place } from "@/modules/destination/queries";
import {
  daysNeededFor,
  planTrip,
  travelEstimate,
  travelProfileFor,
  type Interest,
} from "./planner";

// Real seeded coordinates and Wikidata elevations, so the tests exercise the
// same geography the app plans over.
const DELHI = { lat: 28.61, lng: 77.21, elevationM: 221 };
const MUMBAI = { lat: 19.08, lng: 72.88, elevationM: 14 };
const DHARAMSHALA = { lat: 32.22, lng: 76.32, elevationM: 1457 };
const KAZA = { lat: 32.23, lng: 78.07, elevationM: 3650 };
const AMRITSAR = { lat: 31.63, lng: 74.87, elevationM: 234 };
const ROME = { lat: 41.9, lng: 12.5, elevationM: 21 };
const FLORENCE = { lat: 43.77, lng: 11.26, elevationM: 50 };
const TOKYO = { lat: 35.68, lng: 139.65, elevationM: 6 };
const KYOTO = { lat: 35.01, lng: 135.77 };

let nextId = 0;
function place(kind: string, visitMinutes: number | null = 120): Place {
  nextId++;
  return {
    id: `p${nextId}`,
    name: `Place ${nextId}`,
    slug: `place-${nextId}`,
    kind,
    summary: null,
    lat: 0,
    lng: 0,
    visitMinutes,
    wikidataId: null,
  };
}

function city(name: string, at: { lat: number; lng: number; elevationM?: number }, places: Place[]) {
  return { cityName: name, citySlug: name.toLowerCase(), ...at, places };
}

describe("travelEstimate", () => {
  it("costs fast rail outside India as a short hop, not a full day", () => {
    const rome = travelEstimate(ROME, FLORENCE, "train", travelProfileFor("IT"));
    expect(rome.hours).toBeLessThan(3);
    expect(rome.fullDay).toBe(false);

    const tokyo = travelEstimate(TOKYO, KYOTO, "train", travelProfileFor("JP"));
    expect(tokyo.hours).toBeLessThan(3.5);
    expect(tokyo.fullDay).toBe(false);
  });

  it("does not treat a northern-latitude plain as mountains", () => {
    // Rome and Florence are both north of 30°; the old latitude rule made this
    // a 13-hour mountain drive.
    const leg = travelEstimate(ROME, FLORENCE, "car");
    expect(leg.hours).toBeLessThan(6);
    // Amritsar sits on the Punjab plain at 234m.
    // The old rule called it "high" (north of 31.5°) and charged a mountain climb.
    const amritsar = travelEstimate(DELHI, AMRITSAR, "car");
    const flatTwin = travelEstimate({ ...DELHI }, { ...AMRITSAR, lat: 31.4 }, "car");
    expect(amritsar.hours / amritsar.km).toBeCloseTo(flatTwin.hours / flatTwin.km, 2);
  });

  it("infers a flight for a long plains-to-hills leg rather than a nine-day drive", () => {
    const leg = travelEstimate(MUMBAI, DHARAMSHALA);
    expect(leg.days).toBe(1);
    expect(leg.hours).toBeLessThan(12);
  });

  it("costs a climb into the mountains the same in both directions", () => {
    const up = travelEstimate(DELHI, KAZA, "car");
    const down = travelEstimate(KAZA, DELHI, "car");
    expect(up.hours).toBe(down.hours);
    expect(up.fullDay).toBe(true);
  });

  it("treats a hills-to-hills leg as a slow mountain road", () => {
    const leg = travelEstimate(DHARAMSHALA, KAZA, "car");
    expect(leg.fullDay).toBe(true);
    // Slower than the same distance on the plains.
    const flatTwin = travelEstimate(
      { ...DHARAMSHALA, elevationM: 0 },
      { ...KAZA, elevationM: 0 },
      "car",
    );
    expect(leg.hours).toBeGreaterThan(flatTwin.hours);
  });

  it("makes a bike take more days than a car over the same long road", () => {
    const car = travelEstimate(DELHI, KAZA, "car");
    const bike = travelEstimate(DELHI, KAZA, "bike");
    expect(bike.days).toBeGreaterThanOrEqual(car.days);
    expect(bike.hours).toBeGreaterThan(car.hours);
  });
});

describe("planTrip", () => {
  const interests: Interest[] = ["culture"];

  function input(days: number, extra: Partial<Parameters<typeof planTrip>[0]> = {}) {
    return {
      days,
      interests,
      placesByCity: [
        city("Delhi", DELHI, [place("culture"), place("culture", 240), place("food", 90)]),
        city("Dharamshala", DHARAMSHALA, [place("nature"), place("culture")]),
        city("Kaza", KAZA, [place("nature", 300), place("hidden_gem")]),
      ],
      ...extra,
    };
  }

  it("never puts two cities in one day", () => {
    const plan = planTrip(input(8, { mode: "car" }));
    for (const day of plan.days) {
      for (const p of day.places) expect(p.cityName).toBe(day.cityName);
    }
  });

  it("never schedules a place twice", () => {
    const plan = planTrip(input(10, { mode: "car" }));
    const ids = plan.days.flatMap((d) => d.places.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("keeps a multi-stop day within eight hours including arrival travel", () => {
    const plan = planTrip(input(10, { mode: "car" }));
    for (const day of plan.days) {
      if (day.places.length < 2) continue;
      const sightseeing = day.places.reduce((n, p) => n + (p.visitMinutes ?? 120), 0);
      const travel = day.travel && !day.travel.fullDay ? day.travel.hours * 60 : 0;
      expect(sightseeing + travel).toBeLessThanOrEqual(480);
    }
  });

  it("gives a full-day journey a day of its own with nothing else in it", () => {
    const plan = planTrip(input(10, { mode: "car" }));
    const travelDays = plan.days.filter((d) => d.travel?.fullDay);
    expect(travelDays.length).toBeGreaterThan(0);
    for (const d of travelDays) expect(d.places).toHaveLength(0);
  });

  it("starts from the origin and brings the traveller home", () => {
    const origin = { name: "Mumbai", ...MUMBAI };
    const plan = planTrip(input(10, { origin }));
    expect(plan.days[0].travel?.fromCityName).toBe("Mumbai");
    const last = plan.days[plan.days.length - 1];
    const homeward = last.isReturn ? last.travel : last.returnLeg;
    expect(homeward?.toCityName).toBe("Mumbai");
  });

  it("opens in the city that best matches the stated interest", () => {
    const nature = planTrip({ ...input(10, { mode: "car" }), interests: ["nature"] });
    const culture = planTrip({ ...input(10, { mode: "car" }), interests: ["culture"] });
    expect(culture.days[0].cityName).toBe("Delhi");
    expect(nature.days[0].cityName).not.toBe("Delhi");
  });

  it("keeps every day asked for: leftover days become free days, not a shorter trip", () => {
    const plan = planTrip({
      days: 6,
      interests,
      placesByCity: [city("Rome", ROME, [place("culture"), place("food")])],
    });
    expect(plan.days).toHaveLength(6);
    expect(plan.unfilledDays).toBe(0);
    expect(plan.days.filter((d) => d.places.length > 0)).toHaveLength(2);
    expect(plan.days.filter((d) => d.free)).toHaveLength(4);
    // Places are spread out, one a day, before any free day.
    expect(plan.days[0].places).toHaveLength(1);
    expect(plan.days[1].places).toHaveLength(1);
  });

  it("plans a week in Dharamshala from Chandigarh by train with two places as a week", () => {
    const CHANDIGARH = { lat: 30.73, lng: 76.78, elevationM: 321 };
    const plan = planTrip({
      days: 7,
      interests: ["nature"],
      placesByCity: [city("Dharamshala", DHARAMSHALA, [place("nature"), place("culture")])],
      origin: { name: "Chandigarh", ...CHANDIGARH },
      mode: "train",
    });
    expect(plan.days).toHaveLength(7);
    expect(plan.days.every((d) => d.cityName === "Dharamshala")).toBe(true);
    expect(plan.days.flatMap((d) => d.places)).toHaveLength(2);
    // Arrives on day 1, goes home after day 7.
    expect(plan.days[0].travel?.fromCityName).toBe("Chandigarh");
    expect(plan.days[6].returnLeg?.toCityName).toBe("Chandigarh");
  });

  it("gives extra days to the city that best matches the interests", () => {
    const plan = planTrip({
      days: 6,
      interests: ["nature"],
      placesByCity: [
        city("Delhi", DELHI, [place("culture")]),
        city("Dharamshala", DHARAMSHALA, [place("nature")]),
      ],
      mode: "car",
    });
    const free = plan.days.filter((d) => d.free);
    expect(free.length).toBeGreaterThan(0);
    expect(free.every((d) => d.cityName === "Dharamshala")).toBe(true);
  });

  it("returns an empty plan, not a crash, when there is nothing to plan", () => {
    expect(planTrip({ days: 3, interests, placesByCity: [] })).toEqual({ days: [], unfilledDays: 3 });
  });
});

describe("daysNeededFor", () => {
  it("finds the smallest day count that fits every chosen place", () => {
    const base = {
      days: 1,
      interests: ["culture"] as Interest[],
      placesByCity: [
        city("Delhi", DELHI, [place("culture", 300), place("culture", 300)]),
        city("Kaza", KAZA, [place("nature", 300)]),
      ],
      mode: "car" as const,
    };
    const needed = daysNeededFor(base);
    expect(needed).not.toBeNull();

    const fits = planTrip({ ...base, days: needed! });
    const scheduled = fits.days.flatMap((d) => d.places).length;
    expect(scheduled).toBe(3);

    const short = planTrip({ ...base, days: needed! - 1 });
    expect(short.days.flatMap((d) => d.places).length).toBeLessThan(3);
  });

  it("changes with the travel mode", () => {
    const base = {
      days: 1,
      interests: ["nature"] as Interest[],
      placesByCity: [city("Delhi", DELHI, [place("culture")]), city("Kaza", KAZA, [place("nature")])],
      origin: { name: "Mumbai", ...MUMBAI },
    };
    const flying = daysNeededFor({ ...base, mode: "flight" })!;
    const riding = daysNeededFor({ ...base, mode: "bike" })!;
    expect(riding).toBeGreaterThan(flying);
  });
});
