const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function monthName(month: number) {
  return MONTHS[month - 1] ?? "";
}

/** Formats a month range as "October–November", or a single month. */
export function formatRange(startMonth: number, endMonth: number | null) {
  if (!endMonth || endMonth === startMonth) return monthName(startMonth);
  return `${monthName(startMonth)}–${monthName(endMonth)}`;
}

/**
 * True when `month` falls in the range. Handles ranges that wrap the new year:
 * a Dec–Feb festival must match January, which `start <= m && m <= end` misses.
 */
export function monthInRange(month: number, startMonth: number, endMonth: number | null) {
  const end = endMonth ?? startMonth;
  return startMonth <= end
    ? month >= startMonth && month <= end
    : month >= startMonth || month <= end;
}
