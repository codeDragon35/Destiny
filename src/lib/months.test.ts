import { describe, expect, it } from "vitest";
import { formatRange, monthInRange } from "./months";

describe("monthInRange", () => {
  it("matches inside an ordinary range", () => {
    expect(monthInRange(10, 9, 11)).toBe(true);
    expect(monthInRange(8, 9, 11)).toBe(false);
  });

  it("matches a range that wraps the new year", () => {
    // A Dec–Feb festival must match January; start <= m <= end misses it.
    expect(monthInRange(1, 12, 2)).toBe(true);
    expect(monthInRange(12, 12, 2)).toBe(true);
    expect(monthInRange(2, 12, 2)).toBe(true);
    expect(monthInRange(6, 12, 2)).toBe(false);
  });

  it("treats a missing end as a single month", () => {
    expect(monthInRange(4, 4, null)).toBe(true);
    expect(monthInRange(5, 4, null)).toBe(false);
  });
});

describe("formatRange", () => {
  it("names a single month or a span", () => {
    expect(formatRange(10, null)).toBe("October");
    expect(formatRange(10, 10)).toBe("October");
    expect(formatRange(12, 2)).toBe("December–February");
  });
});
