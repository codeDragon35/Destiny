import { describe, expect, it } from "vitest";
import { isModerator, parseCandidate } from "./rules";

describe("parseCandidate", () => {
  const base = { name: "Dhankar Lake", note: "", collectibleHint: "", lat: "32.09", lng: "78.21" };

  it("accepts a named, located report", () => {
    expect(parseCandidate(base)).toEqual({
      name: "Dhankar Lake",
      note: null,
      collectibleHint: null,
      lat: 32.09,
      lng: 78.21,
    });
  });

  it("keeps a report without a location rather than inventing one", () => {
    const r = parseCandidate({ ...base, lat: "", lng: "" });
    expect(r?.lat).toBeNull();
    expect(r?.lng).toBeNull();
  });

  it("drops null-island and out-of-range coordinates", () => {
    expect(parseCandidate({ ...base, lat: "0", lng: "0" })?.lat).toBeNull();
    expect(parseCandidate({ ...base, lat: "120", lng: "78" })?.lat).toBeNull();
    expect(parseCandidate({ ...base, lng: "" })?.lat).toBeNull();
  });

  it("requires a name", () => {
    expect(parseCandidate({ ...base, name: " " })).toBeNull();
  });
});

describe("isModerator", () => {
  it("matches configured emails case-insensitively", () => {
    expect(isModerator("Ops@Example.com", "a@b.c, ops@example.com")).toBe(true);
    expect(isModerator("x@example.com", "ops@example.com")).toBe(false);
    expect(isModerator("ops@example.com", undefined)).toBe(false);
    expect(isModerator(null, "ops@example.com")).toBe(false);
  });
});
