import { Transaction } from '../types';
import { localDay } from './localDate';
import { isIncome, isSpending } from './spending';

export interface MonthSpend {
  /** YYYY-MM */
  month: string;
  spent: number;
}

export interface YearReview {
  year: number;
  spent: number;
  income: number;
  /** Income minus spending. */
  saved: number;
  /** Share of income kept, 0-100; null with no income. */
  savingsRate: number | null;
  /** Payments that counted as spending. */
  paymentCount: number;
  /** All twelve months, January first. */
  months: MonthSpend[];
  /** Months from the first tracked one up to this month (or December). */
  trackedMonths: number;
  /** Spending per tracked month. */
  averageMonth: number;
  topCategories: { name: string; amount: number; share: number }[];
  topMerchants: { name: string; amount: number; count: number }[];
  biggest: Transaction | null;
  busiestMonth: MonthSpend | null;
  /** The lowest month among finished, tracked months. */
  quietestMonth: MonthSpend | null;
  /**
   * Spending in the year before over the same stretch (1 Jan to today's date
   * for the current year), when tracking covered it; otherwise null.
   */
  previousYearSpent: number | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Years that have any transaction, newest first. */
export function yearsWithData(transactions: Transaction[]): number[] {
  const years = new Set<number>();
  for (const t of transactions) {
    const day = localDay(t.date);
    if (day) years.add(Number(day.slice(0, 4)));
  }
  return [...years].sort((a, b) => b - a);
}

/** A year's spending, income and highlights, up to today for this year. */
export function buildYearReview(transactions: Transaction[], year: number, today: string): YearReview {
  const prefix = String(year);
  const thisYear = today.slice(0, 4) === prefix;
  const cutoff = thisYear ? today : `${prefix}-12-31`;

  let firstDay = '';
  for (const t of transactions) {
    const day = localDay(t.date);
    if (day && (!firstDay || day < firstDay)) firstDay = day;
  }

  const monthTotals = new Array(12).fill(0) as number[];
  const categoryTotals = new Map<string, number>();
  const merchants = new Map<string, { names: Map<string, number>; amount: number; count: number }>();
  let spent = 0;
  let income = 0;
  let paymentCount = 0;
  let biggest: Transaction | null = null;
  let previousYearSpent = 0;
  const prevStart = `${year - 1}-01-01`;
  const prevEnd = `${year - 1}-${cutoff.slice(5)}`;

  for (const t of transactions) {
    const day = localDay(t.date);
    if (!day) continue;

    if (day >= prevStart && day <= prevEnd && isSpending(t)) previousYearSpent += t.amount;
    if (!day.startsWith(prefix) || day > cutoff) continue;

    if (isIncome(t)) {
      income += t.amount;
      continue;
    }
    if (!isSpending(t)) continue;

    spent += t.amount;
    paymentCount += 1;
    monthTotals[Number(day.slice(5, 7)) - 1] += t.amount;
    const category = t.category || 'Other';
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + t.amount);

    const name = t.merchant.trim() || 'Unknown';
    const key = name.toLowerCase();
    const entry = merchants.get(key) ?? { names: new Map<string, number>(), amount: 0, count: 0 };
    entry.names.set(name, (entry.names.get(name) ?? 0) + 1);
    entry.amount += t.amount;
    entry.count += 1;
    merchants.set(key, entry);

    if (!biggest || t.amount > biggest.amount) biggest = t;
  }

  const months: MonthSpend[] = monthTotals.map((value, i) => ({ month: `${prefix}-${pad(i + 1)}`, spent: value }));
  const firstMonth = firstDay.slice(0, 7);
  const lastMonth = cutoff.slice(0, 7);
  const tracked = firstDay ? months.filter((m) => m.month >= firstMonth && m.month <= lastMonth) : [];

  const withSpending = tracked.filter((m) => m.spent > 0);
  const busiestMonth = withSpending.reduce<MonthSpend | null>((best, m) => (!best || m.spent > best.spent ? m : best), null);
  // A month still running isn't "quiet" yet, and a month tracking began in part-way is not a fair low.
  const finished = tracked.filter(
    (m) => m.month < today.slice(0, 7) && (m.month > firstMonth || firstDay.endsWith('-01')),
  );
  const quietestMonth = finished.reduce<MonthSpend | null>((low, m) => (!low || m.spent < low.spent ? m : low), null);

  const topCategories = [...categoryTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, amount]) => ({ name, amount, share: spent > 0 ? (amount / spent) * 100 : 0 }));

  const topMerchants = [...merchants.values()]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((m) => ({
      name: [...m.names.entries()].sort((a, b) => b[1] - a[1])[0][0],
      amount: m.amount,
      count: m.count,
    }));

  // Only compare when tracking already covered the first week of last year.
  const coveredLastYear = !!firstDay && firstDay <= `${year - 1}-01-07`;

  return {
    year,
    spent,
    income,
    saved: income - spent,
    savingsRate: income > 0 ? ((income - spent) / income) * 100 : null,
    paymentCount,
    months,
    trackedMonths: tracked.length,
    averageMonth: tracked.length > 0 ? spent / tracked.length : 0,
    topCategories,
    topMerchants,
    biggest,
    busiestMonth,
    quietestMonth,
    previousYearSpent: coveredLastYear ? previousYearSpent : null,
  };
}

export const monthName = (month: string, style: 'long' | 'short' = 'long'): string => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: style });
};

/** Percent change from last year, rounded; null when there's nothing to compare. */
export function changeFromLastYear(review: Pick<YearReview, 'spent' | 'previousYearSpent'>): number | null {
  if (review.previousYearSpent === null || review.previousYearSpent <= 0) return null;
  return Math.round(((review.spent - review.previousYearSpent) / review.previousYearSpent) * 100);
}

/** A short text summary of the year for the share sheet. */
export function yearReviewShareText(review: YearReview, formatAmount: (n: number) => string, today: string): string {
  const soFar = today.slice(0, 4) === String(review.year) ? ' so far' : '';
  const lines = [`My ${review.year}${soFar} with Jarvis`];
  lines.push(
    `Spent ${formatAmount(review.spent)} across ${review.paymentCount} ${review.paymentCount === 1 ? 'payment' : 'payments'}`,
  );
  if (review.income > 0) {
    const rate = review.savingsRate !== null ? ` (${Math.round(review.savingsRate)}% of income)` : '';
    lines.push(
      review.saved >= 0
        ? `Income ${formatAmount(review.income)} · saved ${formatAmount(review.saved)}${rate}`
        : `Income ${formatAmount(review.income)} · spent ${formatAmount(-review.saved)} more than came in`,
    );
  }
  const change = changeFromLastYear(review);
  if (change !== null) {
    lines.push(
      change === 0
        ? `Same as ${review.year - 1}`
        : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${review.year - 1}${soFar ? ' by this date' : ''}`,
    );
  }
  const top = review.topCategories[0];
  if (top) lines.push(`Top category: ${top.name} (${Math.round(top.share)}%)`);
  const merchant = review.topMerchants[0];
  if (merchant) lines.push(`Top merchant: ${merchant.name} (${formatAmount(merchant.amount)})`);
  if (review.busiestMonth) {
    lines.push(`Biggest month: ${monthName(review.busiestMonth.month)} (${formatAmount(review.busiestMonth.spent)})`);
  }
  return lines.join('\n');
}
