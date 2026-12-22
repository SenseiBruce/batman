import type { Transaction } from '../types';
import { localDay, localMonth, shiftMonth } from './localDate';
import { isSpending } from './spending';

type TrendTx = Pick<Transaction, 'amount' | 'category' | 'date' | 'type' | 'isTransfer'>;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The last `count` months, oldest first, ending with the month of `now` (YYYY-MM, local time). */
export function recentMonths(now: Date, count: number): string[] {
  const thisMonth = localMonth(now);
  const months: string[] = [];
  for (let i = count - 1; i >= 0; i--) months.push(shiftMonth(thisMonth, -i));
  return months;
}

/** Counted spending per category per month: totals[category][month]. */
export function spendingByCategoryMonth(
  transactions: TrendTx[],
  months: string[],
): Record<string, Record<string, number>> {
  const wanted = new Set(months);
  const totals: Record<string, Record<string, number>> = {};
  for (const t of transactions) {
    if (!isSpending(t)) continue;
    const month = localMonth(t.date);
    if (!wanted.has(month)) continue;
    const byMonth = (totals[t.category] ??= {});
    byMonth[month] = round2((byMonth[month] ?? 0) + t.amount);
  }
  return totals;
}

/**
 * Chart rows for a line chart, one per month, with the given categories as keys.
 * A month with no spending in a category shows 0.
 */
export function categoryTrendRows(
  transactions: TrendTx[],
  months: string[],
  categories: string[],
  label: (month: string) => string,
): Array<Record<string, string | number>> {
  const totals = spendingByCategoryMonth(transactions, months);
  return months.map((month) => {
    const row: Record<string, string | number> = { month: label(month) };
    for (const category of categories) row[category] = totals[category]?.[month] ?? 0;
    return row;
  });
}

/** Categories with the most counted spending over the months, biggest first. */
export function topCategories(transactions: TrendTx[], months: string[], limit = 3): string[] {
  const totals = spendingByCategoryMonth(transactions, months);
  return Object.entries(totals)
    .map(([category, byMonth]) => [category, Object.values(byMonth).reduce((a, b) => a + b, 0)] as const)
    .filter(([, total]) => total > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([category]) => category);
}

/**
 * How this month compares with a usual month.
 * - above: this month has already passed the usual month's total
 * - ahead: spending faster than usual for this point in the month
 * - lower: past mid-month and well under the usual pace
 * - steady: about the usual pace
 * - new: nothing here in the months before
 */
export type CategoryPaceStatus = 'above' | 'ahead' | 'steady' | 'lower' | 'new';

export interface CategoryPace {
  category: string;
  /** Counted spending so far this month. */
  thisMonth: number;
  /** Average monthly spending over the months before that had any spending. 0 when none. */
  usual: number;
  /** This month so far as a percentage of the usual month (null when there is no usual). */
  percentOfUsual: number | null;
  status: CategoryPaceStatus;
}

export interface CategoryPaceSummary {
  rows: CategoryPace[];
  /** How much of this month has gone, 0 to 1 (today counts as a whole day). */
  monthFraction: number;
  /** How many earlier months the usual is based on (months with any spending). */
  monthsCompared: number;
}

/**
 * Compare each category's spending this month with its usual month: the average of
 * the `lookback` months before, counting only months in which anything was spent, so
 * months before the app was in use do not pull the usual down.
 */
export function compareWithUsual(
  transactions: TrendTx[],
  now: Date,
  lookback = 3,
): CategoryPaceSummary {
  const months = recentMonths(now, lookback + 1);
  const thisMonth = months[months.length - 1];
  const earlier = months.slice(0, -1);
  const totals = spendingByCategoryMonth(transactions, months);

  const activeMonths = earlier.filter((month) =>
    Object.values(totals).some((byMonth) => (byMonth[month] ?? 0) > 0),
  );
  const monthsCompared = activeMonths.length;

  const [y, m, d] = localDay(now).split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const monthFraction = Math.min(1, Math.max(0, d / daysInMonth));

  const rows: CategoryPace[] = [];
  for (const [category, byMonth] of Object.entries(totals)) {
    const current = byMonth[thisMonth] ?? 0;
    const earlierTotal = activeMonths.reduce((sum, month) => sum + (byMonth[month] ?? 0), 0);
    const usual = monthsCompared > 0 ? round2(earlierTotal / monthsCompared) : 0;
    if (current <= 0 && usual <= 0) continue;

    let status: CategoryPaceStatus;
    if (usual <= 0) status = 'new';
    else if (current > usual) status = 'above';
    else {
      const expectedSoFar = usual * monthFraction;
      if (current > expectedSoFar * 1.25) status = 'ahead';
      else if (monthFraction >= 0.5 && current < expectedSoFar * 0.75) status = 'lower';
      else status = 'steady';
    }

    rows.push({
      category,
      thisMonth: round2(current),
      usual,
      percentOfUsual: usual > 0 ? Math.round((current / usual) * 100) : null,
      status,
    });
  }

  const order: Record<CategoryPaceStatus, number> = { above: 0, ahead: 1, new: 2, steady: 3, lower: 4 };
  rows.sort(
    (a, b) =>
      order[a.status] - order[b.status] ||
      Math.max(b.thisMonth, b.usual) - Math.max(a.thisMonth, a.usual) ||
      a.category.localeCompare(b.category),
  );

  return { rows, monthFraction, monthsCompared };
}

/** A short line that says how a category is going, for the list under the chart. */
export function describePace(row: CategoryPace, format: (amount: number) => string): string {
  switch (row.status) {
    case 'new':
      return 'Nothing here in the months before';
    case 'above':
      return `Already ${format(row.thisMonth - row.usual)} over your usual month`;
    case 'ahead':
      return `Faster than usual: ${row.percentOfUsual}% of a usual month spent`;
    case 'lower':
      return `Below usual: ${row.percentOfUsual}% of a usual month spent`;
    default:
      return `About usual: ${row.percentOfUsual}% of a usual month spent`;
  }
}
