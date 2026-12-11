import { describe, expect, it } from "vitest";
import { EMPTY_PREFILL, prefillFromSearchParams, prefillToQuery, sanitizePrefill } from "./prefill";

describe("sanitizePrefill", () => {
  it("keeps valid values", () => {
    expect(
      sanitizePrefill({
        days: "7",
        origin: "Delhi",
        startDate: "2027-03-14",
        budget: "100000",
        interests: ["nature", "culture"],
        dietary: "vegetarian",
        mode: "train",
      }),
    ).toEqual({
      days: 7,
      origin: "Delhi",
      startDate: "2027-03-14",
      budget: 100000,
      interests: ["nature", "culture"],
      dietary: "vegetarian",
      mode: "train",
    });
  });

  it("drops anything outside what the planner accepts", () => {
    expect(
      sanitizePrefill({
        days: 90,
        startDate: "next tuesday",
        budget: -5,
        interests: ["nature", "nightlife", "nature"],
        mode: "teleport",
      }),
    ).toEqual({ ...EMPTY_PREFILL, interests: ["nature"] });
  });

  it("strips control characters and caps free text", () => {
    const p = sanitizePrefill({ dietary: "veg\u0000\nan " + "x".repeat(500) });
    expect(p.dietary).not.toMatch(/[\u0000-\u001f]/);
    expect(p.dietary!.length).toBeLessThanOrEqual(120);
  });
});

describe("prefill query round trip", () => {
  it("survives encoding into a URL and back", () => {
    const p = sanitizePrefill({
      days: 4,
      origin: "Mumbai",
      interests: ["food", "hidden_gem"],
      mode: "flight",
    });
    const params = Object.fromEntries(new URLSearchParams(prefillToQuery(p)));
    expect(prefillFromSearchParams(params)).toEqual(p);
  });

  it("encodes an empty prefill as nothing", () => {
    expect(prefillToQuery(EMPTY_PREFILL)).toBe("");
  });
});
