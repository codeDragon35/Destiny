"use client";

import { useState } from "react";

/** Rupees with Indian digit grouping: 20000 → "20,000", 100000 → "1,00,000". */
export function formatRupees(digits: string) {
  const n = digits.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);
  return n ? Number(n).toLocaleString("en-IN") : "";
}

/**
 * Budget field that reads the way people write money — "₹ 20,000" — while
 * typing. A number input cannot show separators, and a lakh is hard to count
 * as 100000. The server strips the commas.
 */
export default function BudgetInput({ defaultValue }: { defaultValue?: number | null }) {
  const [value, setValue] = useState(defaultValue ? formatRupees(String(defaultValue)) : "");

  return (
    <div className="mt-1.5 flex w-44 items-center rounded-md border border-ink/10 bg-paper px-3 focus-within:border-clay">
      <span aria-hidden className="text-neutral-600">
        ₹
      </span>
      <input
        id="budget"
        name="budget"
        inputMode="numeric"
        autoComplete="off"
        placeholder="1,00,000"
        value={value}
        onChange={(e) => setValue(formatRupees(e.target.value))}
        className="w-full bg-transparent py-2 pl-2 text-ink outline-none placeholder:text-neutral-500"
      />
    </div>
  );
}
