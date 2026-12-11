import { describe, expect, it } from "vitest";
import { canEditTrip } from "./access-rule";

describe("canEditTrip", () => {
  it("lets anyone edit a trip planned signed out", () => {
    expect(canEditTrip(null, null)).toBe(true);
    expect(canEditTrip(null, "u1")).toBe(true);
  });

  it("lets only the owner edit an owned trip", () => {
    expect(canEditTrip("u1", "u1")).toBe(true);
    expect(canEditTrip("u1", "u2")).toBe(false);
  });

  it("never lets a signed-out viewer edit an owned trip", () => {
    expect(canEditTrip("u1", null)).toBe(false);
  });
});

describe("canEditTrip with co-travellers", () => {
  it("lets a member edit an owned trip", () => {
    expect(canEditTrip("u1", "u2", true)).toBe(true);
  });

  it("never lets a signed-out viewer in, even if flagged as a member", () => {
    expect(canEditTrip("u1", null, true)).toBe(false);
  });
});
