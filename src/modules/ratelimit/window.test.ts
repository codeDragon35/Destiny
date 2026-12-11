import { describe, expect, it } from "vitest";
import { MemoryWindow } from "./window";

describe("MemoryWindow", () => {
  it("counts hits within a window and resets after it", () => {
    const w = new MemoryWindow();
    expect(w.hit("a", 1000, 0)).toBe(1);
    expect(w.hit("a", 1000, 500)).toBe(2);
    expect(w.hit("b", 1000, 500)).toBe(1);
    expect(w.hit("a", 1000, 1000)).toBe(1);
  });

  it("stays bounded in size", () => {
    const w = new MemoryWindow(3);
    for (let i = 0; i < 10; i++) w.hit(`k${i}`, 60_000, 0);
    // The newest key still counts correctly after eviction.
    expect(w.hit("k9", 60_000, 1)).toBe(2);
  });
});
