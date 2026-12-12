import { describe, expect, it } from "vitest";
import { buildTripNotes, type NotesInput } from "./notes";
import type { PlannedDay, PlannedPlace } from "./planner";

const place = (id: string, cityName: string, visitMinutes = 120): PlannedPlace => ({
  id,
  name: `Place ${id}`,
  slug: id,
  kind: "nature",
  summary: null,
  lat: 0,
  lng: 0,
  visitMinutes,
  wikidataId: null,
  cityName,
  citySlug: cityName.toLowerCase(),
});

const leg = (from: string, to: string, hours: number) => ({
  fromCityName: from,
  toCityName: to,
  km: Math.round(hours * 40),
  hours,
  fullDay: hours > 6,
  days: 1,
});

// Delhi → (road day) → Kaza for two days → Shimla, home by the evening.
const days: PlannedDay[] = [
  { day: 1, cityName: "Kaza", places: [], travel: leg("Delhi", "Kaza", 13) },
  { day: 2, cityName: "Kaza", places: [place("key", "Kaza"), place("langza", "Kaza", 360)] },
  { day: 3, cityName: "Kaza", places: [place("dhankar", "Kaza", 90)] },
  {
    day: 4,
    cityName: "Shimla",
    places: [place("ridge", "Shimla", 120)],
    travel: leg("Kaza", "Shimla", 5),
    returnLeg: leg("Shimla", "Delhi", 5.5),
  },
];

const base: NotesInput = {
  days,
  elevations: new Map([
    ["Delhi", 221],
    ["Kaza", 3650],
    ["Shimla", 2205],
  ]),
  origin: "Delhi",
  startDate: null,
  bestMonths: new Map(),
  events: new Map(),
  collectibleCount: 0,
};

describe("buildTripNotes", () => {
  const notes = buildTripNotes(base);

  it("warns about altitude on the first day in a high city, with the climb", () => {
    expect(notes.days.get(1)?.join(" ")).toMatch(/Kaza sits at 3,650 m — 3,429 m higher than Delhi/);
    // Only once per city.
    expect(notes.days.get(2)?.join(" ") ?? "").not.toMatch(/sits at/);
  });

  it("does not warn below the altitude line", () => {
    expect(notes.days.get(4)?.join(" ")).not.toMatch(/sits at/);
  });

  it("gives road advice on a full mountain travel day", () => {
    expect(notes.days.get(1)?.join(" ")).toMatch(/first light/);
  });

  it("flags a full day and a light one", () => {
    expect(notes.days.get(2)?.join(" ")).toMatch(/A full day — about 8 hours/);
    expect(notes.days.get(3)?.join(" ")).toMatch(/A light day/);
  });

  it("explains a morning lost to travel and the journey home", () => {
    const d4 = notes.days.get(4)!.join(" ");
    expect(d4).toMatch(/The 5-hour journey from Kaza takes the morning/);
    expect(d4).toMatch(/journey home to Delhi takes about 5.5 hours/);
  });

  it("summarises route, road days and the highest stop", () => {
    expect(notes.overview[0]).toBe("4 days: Kaza → Shimla, starting and ending in Delhi.");
    expect(notes.overview.join(" ")).toMatch(/1 of them is spent on the road/);
    expect(notes.overview.join(" ")).toMatch(/Highest stop: Kaza at 3,650 m/);
  });

  it("asks for a date when seasons exist but no date is set", () => {
    const n = buildTripNotes({ ...base, bestMonths: new Map([["key", [6, 7, 8, 9]]]) });
    expect(n.overview.join(" ")).toMatch(/Add a start date/);
  });

  it("counts off-season places and names catchable events by each day's month", () => {
    const n = buildTripNotes({
      ...base,
      // Trip starts 30 Sep, so day 2 is 1 October.
      startDate: "2026-09-30",
      bestMonths: new Map([
        ["key", [6, 7, 8, 9]],
        ["ridge", [3, 4, 5, 10]],
      ]),
      events: new Map([["langza", [{ name: "Ladarcha Fair", startMonth: 10, endMonth: null }]]]),
      collectibleCount: 2,
    });
    const text = n.overview.join(" ");
    expect(text).toMatch(/1 place is better at another time of year/);
    expect(text).toMatch(/You'll be there for Ladarcha Fair/);
    expect(text).toMatch(/2 things to collect/);
  });

  it("says nothing it has no data for", () => {
    const n = buildTripNotes({ ...base, elevations: new Map() });
    expect([...n.days.values()].flat().join(" ")).not.toMatch(/sits at|first light/);
    expect(n.overview.join(" ")).not.toMatch(/Highest/);
  });

  it("counts free days in the overview", () => {
    const withFree = [...days, { day: 5, cityName: "Shimla", places: [], free: true }];
    const n = buildTripNotes({ ...base, days: withFree });
    expect(n.overview.join(" ")).toMatch(/1 free day with nothing scheduled/);
  });
});
