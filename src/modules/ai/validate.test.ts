import { describe, expect, it } from "vitest";
import { validateInterpretation, validateNarrative } from "./validate";
import type { PlannedDay } from "@/modules/trip/planner";

const known = { originNames: ["Delhi", "Mumbai"], regionSlugs: ["meghalaya", "kerala"] };

describe("validateInterpretation", () => {
  it("keeps values the app can act on", () => {
    const r = validateInterpretation(
      {
        days: 10,
        origin: "delhi",
        interests: ["nature", "culture"],
        dietary: "vegetarian",
        budget: 100000,
        mode: "train",
        regionSlug: "kerala",
        understood: "Ten quiet vegetarian days in Kerala by train from Delhi.",
      },
      known,
    );
    expect(r.prefill.origin).toBe("Delhi");
    expect(r.prefill.days).toBe(10);
    expect(r.regionSlug).toBe("kerala");
  });

  it("drops an origin or region we cannot place rather than guessing", () => {
    const r = validateInterpretation({ origin: "Atlantis", regionSlug: "narnia" }, known);
    expect(r.prefill.origin).toBeNull();
    expect(r.regionSlug).toBeNull();
  });

  it("survives a malformed response", () => {
    const r = validateInterpretation({ days: "lots", interests: "everything" }, known);
    expect(r.prefill.days).toBeNull();
    expect(r.prefill.interests).toEqual([]);
    expect(r.understood).toBe("");
  });
});

describe("validateNarrative", () => {
  const plan = [
    { day: 1, cityName: "Shillong", places: [] },
    { day: 2, cityName: "Cherrapunji", places: [] },
  ] as PlannedDay[];

  it("keeps notes only for days and cities in the plan", () => {
    const n = validateNarrative(
      {
        overview: "A wet, green week.",
        days: [
          { day: 1, note: "Arrive and walk Ward's Lake." },
          { day: 1, note: "duplicate" },
          { day: 9, note: "a day that does not exist" },
        ],
        food: [
          { cityName: "Shillong", tip: "Try jadoh." },
          { cityName: "Paris", tip: "Croissants." },
        ],
      },
      plan,
      "test-model",
    );
    expect(n?.days).toEqual([{ day: 1, note: "Arrive and walk Ward's Lake." }]);
    expect(n?.food.map((f) => f.cityName)).toEqual(["Shillong"]);
    expect(n?.model).toBe("test-model");
  });

  it("returns null when there is nothing usable", () => {
    expect(validateNarrative({ days: "nope" }, plan, "m")).toBeNull();
  });
});
