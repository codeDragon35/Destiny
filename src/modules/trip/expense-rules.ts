export const EXPENSE_CATEGORIES = [
  { value: "stay", label: "Stay" },
  { value: "food", label: "Food" },
  { value: "transport", label: "Getting around" },
  { value: "entry", label: "Tickets & entry" },
  { value: "shopping", label: "Shopping" },
  { value: "other", label: "Other" },
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["value"];

export function categoryLabel(value: string) {
  return EXPENSE_CATEGORIES.find((c) => c.value === value)?.label ?? "Other";
}

/** Largest single entry accepted — guards against a stray extra zero. */
export const MAX_EXPENSE = 10_000_000;

export type ExpenseInput = {
  category: ExpenseCategory;
  amount: number;
  note: string | null;
  dayNumber: number | null;
};

/**
 * Validates a submitted expense. Returns null rather than throwing, so a bad
 * form submission is ignored instead of erroring the page.
 */
export function parseExpense(
  raw: { category: unknown; amount: unknown; note: unknown; day: unknown },
  tripDays: number,
): ExpenseInput | null {
  const category = EXPENSE_CATEGORIES.find((c) => c.value === raw.category)?.value;
  if (!category) return null;

  const amount = Math.round(Number(String(raw.amount ?? "").replace(/[,\s₹]/g, "")));
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_EXPENSE) return null;

  const note = String(raw.note ?? "").trim().slice(0, 200) || null;

  const day = Number(raw.day);
  const dayNumber = Number.isInteger(day) && day >= 1 && day <= tripDays ? day : null;

  return { category, amount, note, dayNumber };
}

/** Spend per category, largest first, with each category's share of the total. */
export function summariseExpenses(rows: { category: string; amount: number }[]) {
  const total = rows.reduce((n, r) => n + r.amount, 0);
  const byCategory = new Map<string, number>();
  for (const r of rows) byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + r.amount);
  const categories = [...byCategory.entries()]
    .map(([category, amount]) => ({
      category,
      label: categoryLabel(category),
      amount,
      share: total > 0 ? amount / total : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
  return { total, categories };
}
