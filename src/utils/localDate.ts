/**
 * Dates in the phone's own time zone. Transactions are stored as UTC
 * timestamps, so slicing the ISO string files a payment made at 1 AM in
 * India under the day (and on the 1st, the month) before.
 */
const pad = (n: number) => String(n).padStart(2, '0');

const toDate = (value: Date | string | number): Date =>
  value instanceof Date ? value : new Date(value);

// A stored date with no time of day: a bare YYYY-MM-DD, or exactly UTC
// midnight, which is how SMS and older imports save a date the bank gave
// without a time. Its calendar day is kept as written in every time zone.
const DATE_ONLY = /^(\d{4}-\d{2}-\d{2})(?:T00:00(?::00(?:\.000)?)?Z)?$/;

/** YYYY-MM-DD in local time, or '' for an invalid date. */
export function localDay(value: Date | string | number): string {
  if (typeof value === 'string') {
    const dateOnly = DATE_ONLY.exec(value);
    if (dateOnly) return dateOnly[1];
  }
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** YYYY-MM in local time, or '' for an invalid date. */
export function localMonth(value: Date | string | number): string {
  return localDay(value).slice(0, 7);
}

/** The first day of a YYYY-MM month, at local midnight. */
export function monthStart(month: string): Date {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, (m || 1) - 1, 1);
}

/** Move a YYYY-MM month by whole months, with no time zone involved. */
export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split('-').map(Number);
  const index = year * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}
