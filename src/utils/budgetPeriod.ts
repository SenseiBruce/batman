import { BudgetConfig, Category, Transaction } from '../types';
import { localDay } from './localDate';
import { isSpending } from './spending';

/**
 * Budget periods as whole days in the phone's own calendar. A week runs
 * Monday to Sunday (as BudgetService.getBudgetPeriod always had it), a month
 * is the calendar month and a year runs 1 January to 31 December.
 *
 * Days are YYYY-MM-DD strings and all day maths is done in UTC, so a
 * daylight saving change can never move a period by a day.
 */
export type BudgetPeriod = BudgetConfig['period'];

export interface PeriodRange {
  period: BudgetPeriod;
  /** First day, YYYY-MM-DD, included. */
  start: string;
  /** Last day, YYYY-MM-DD, included. */
  end: string;
  /** Names this period: YYYY-MM-DD (the Monday) for a week, YYYY-MM, or YYYY. */
  key: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

const parts = (day: string): [number, number, number] => {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
};

const fromUtc = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** The day n days after (or before, for negative n) a YYYY-MM-DD day. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = parts(day);
  return fromUtc(Date.UTC(y, m - 1, d + n));
}

/** Days from one YYYY-MM-DD day to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** The period a category's budget is for. Anything unknown counts as monthly. */
export function budgetPeriodOf(category: Pick<Category, 'budgetConfig'>): BudgetPeriod {
  const period = category.budgetConfig?.period;
  return period === 'weekly' || period === 'yearly' ? period : 'monthly';
}

/** The period of the given kind that contains `day` (YYYY-MM-DD). */
export function periodRange(period: BudgetPeriod, day: string): PeriodRange {
  const [y, m, d] = parts(day);
  if (period === 'weekly') {
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
    const start = addDays(day, -((weekday + 6) % 7));
    return { period, start, end: addDays(start, 6), key: start };
  }
  if (period === 'yearly') {
    return { period, start: `${y}-01-01`, end: `${y}-12-31`, key: String(y) };
  }
  const month = `${y}-${pad(m)}`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { period: 'monthly', start: `${month}-01`, end: `${month}-${pad(lastDay)}`, key: month };
}

/** The period of the same kind just before `range`. */
export function previousPeriod(range: PeriodRange): PeriodRange {
  return periodRange(range.period, addDays(range.start, -1));
}

/** The period `range` falls in, moved by `steps` periods of its kind. */
export function shiftPeriod(range: PeriodRange, steps: number): PeriodRange {
  let current = range;
  if (range.period === 'weekly') return periodRange('weekly', addDays(range.start, steps * 7));
  for (let i = 0; i < Math.abs(steps); i++) {
    current =
      steps < 0 ? previousPeriod(current) : periodRange(current.period, addDays(current.end, 1));
  }
  return current;
}

/** Number of days in a period. */
export function daysInPeriod(range: PeriodRange): number {
  return daysBetween(range.start, range.end) + 1;
}

/**
 * Days left in a period counting `today`: all of them before it starts,
 * none once it has ended.
 */
export function daysLeftInPeriod(range: PeriodRange, today: string): number {
  if (today > range.end) return 0;
  if (today < range.start) return daysInPeriod(range);
  return daysBetween(today, range.end) + 1;
}

/** Spending in one category on the days of `range`. */
export function spentInPeriod(
  categoryName: string,
  transactions: Transaction[],
  range: Pick<PeriodRange, 'start' | 'end'>
): number {
  return transactions
    .filter((t) => {
      if (t.category !== categoryName || !isSpending(t)) return false;
      const day = localDay(t.date);
      return day !== '' && day >= range.start && day <= range.end;
    })
    .reduce((sum, t) => sum + t.amount, 0);
}

/**
 * What a category's budget allows for one calendar month (YYYY-MM), used
 * only for monthly totals. A weekly budget counts for each day of the month
 * (budget x days / 7), so a 31-day month gets a little over four weeks of
 * it; a yearly budget counts the same way over the days of its year. A
 * monthly budget is itself.
 */
export function monthlyShare(category: Pick<Category, 'budget' | 'budgetConfig'>, month: string): number {
  const period = budgetPeriodOf(category);
  if (period === 'monthly') return category.budget;
  const monthRange = periodRange('monthly', `${month}-01`);
  const days = daysInPeriod(monthRange);
  const perDay =
    period === 'weekly'
      ? category.budget / 7
      : category.budget / daysInPeriod(periodRange('yearly', monthRange.start));
  return Math.round(perDay * days * 100) / 100;
}

/** "Dec 21 – Dec 27" for a range. */
export function formatPeriodRange(range: Pick<PeriodRange, 'start' | 'end'>): string {
  const show = (day: string) => {
    const [y, m, d] = parts(day);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  };
  return `${show(range.start)} – ${show(range.end)}`;
}

/** "weekly" -> "this week's", for alert and card wording. */
export function periodNoun(period: BudgetPeriod): string {
  return period === 'weekly' ? 'week' : period === 'yearly' ? 'year' : 'month';
}
