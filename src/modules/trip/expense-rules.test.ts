import { describe, expect, it } from "vitest";
import { parseExpense, summariseExpenses } from "./expense-rules";

describe("parseExpense", () => {
  const ok = { category: "food", amount: "450", note: " Momos ", day: "2" };

  it("accepts a well-formed entry and trims the note", () => {
    expect(parseExpense(ok, 5)).toEqual({ category: "food", amount: 450, note: "Momos", dayNumber: 2 });
  });

  it("accepts amounts typed with separators or a rupee sign", () => {
    expect(parseExpense({ ...ok, amount: "₹1,250" }, 5)?.amount).toBe(1250);
  });

  it("rejects unknown categories and non-positive or absurd amounts", () => {
    expect(parseExpense({ ...ok, category: "bribes" }, 5)).toBeNull();
    expect(parseExpense({ ...ok, amount: "0" }, 5)).toBeNull();
    expect(parseExpense({ ...ok, amount: "-5" }, 5)).toBeNull();
    expect(parseExpense({ ...ok, amount: "abc" }, 5)).toBeNull();
    expect(parseExpense({ ...ok, amount: "999999999" }, 5)).toBeNull();
  });

  it("drops a day outside the trip rather than storing it", () => {
    expect(parseExpense({ ...ok, day: "9" }, 5)?.dayNumber).toBeNull();
    expect(parseExpense({ ...ok, day: "" }, 5)?.dayNumber).toBeNull();
  });
});

describe("summariseExpenses", () => {
  it("totals by category, largest first", () => {
    const s = summariseExpenses([
      { category: "food", amount: 300 },
      { category: "stay", amount: 2000 },
      { category: "food", amount: 200 },
    ]);
    expect(s.total).toBe(2500);
    expect(s.categories.map((c) => [c.category, c.amount])).toEqual([
      ["stay", 2000],
      ["food", 500],
    ]);
    expect(s.categories[1].share).toBeCloseTo(0.2);
  });

  it("handles no spending", () => {
    expect(summariseExpenses([])).toEqual({ total: 0, categories: [] });
  });
});
