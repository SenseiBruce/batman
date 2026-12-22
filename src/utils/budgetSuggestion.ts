import { Transaction } from '../types';
import { localDay } from './localDate';
import { BudgetPeriod, PeriodRange, periodRange, previousPeriod, spentInPeriod } from './budgetPeriod';

/** A budget amount drawn from what you really spent in a category. */
export interface BudgetSuggestion {
  period: BudgetPeriod;
  /** Average spending for one period of this kind, unrounded. */
  average: number;
  /** The average rounded up to a round number; 0 when nothing was spent. */
  amount: number;
  /** How many finished weeks or months the average is taken over. */
  count: number;
  /** What `count` counts. A yearly suggestion is twelve average months. */
  unit: 'week' | 'month';
}

/** Finished periods looked at: 8 weeks, 3 months, or 12 months for a year. */
const LOOK_BACK = { weekly: 8, monthly: 3, yearly: 12 } as const;

/** Round up to a step that suits the size: 10, 50, 100, 500 or 1,000. */
export function roundUpBudget(value: number): number {
  if (!(value > 0)) return 0;
  const step = value < 100 ? 10 : value < 1000 ? 50 : value < 10000 ? 100 : value < 100000 ? 500 : 1000;
  return Math.ceil(value / step - 1e-9) * step;
}

/**
 * What a category's budget could be for the chosen period, from the last
 * finished weeks or months. Only periods that start on or after the first
 * day you have any transaction count, so a month before you started tracking
 * does not pull the average down. Spending is counted the way budgets count
 * it. Null when no finished period is covered yet.
 */
export function suggestBudget(
  categoryName: string,
  transactions: Transaction[],
  period: BudgetPeriod,
  today: string
): BudgetSuggestion | null {
  let firstDay = '';
  for (const t of transactions) {
    const day = localDay(t.date);
    if (day && (!firstDay || day < firstDay)) firstDay = day;
  }
  if (!firstDay) return null;

  const unitPeriod: BudgetPeriod = period === 'weekly' ? 'weekly' : 'monthly';
  const wanted = LOOK_BACK[period];
  const ranges: PeriodRange[] = [];
  let range = previousPeriod(periodRange(unitPeriod, today));
  while (ranges.length < wanted && range.start >= firstDay) {
    ranges.push(range);
    range = previousPeriod(range);
  }
  if (ranges.length === 0) return null;

  const total = ranges.reduce((sum, r) => sum + spentInPeriod(categoryName, transactions, r), 0);
  const perUnit = total / ranges.length;
  const average = Math.round((period === 'yearly' ? perUnit * 12 : perUnit) * 100) / 100;

  return {
    period,
    average,
    amount: roundUpBudget(average),
    count: ranges.length,
    unit: unitPeriod === 'weekly' ? 'week' : 'month',
  };
}

/** "You spent about ₹4,230 a month over the last 3 months." */
export function budgetSuggestionText(
  suggestion: BudgetSuggestion,
  categoryName: string,
  formatAmount: (amount: number) => string
): string {
  const { count, unit } = suggestion;
  const span = count === 1 ? `last ${unit}` : `last ${count} ${unit}s`;
  if (suggestion.average <= 0) return `Nothing spent on ${categoryName} in the ${span}.`;
  const amount = formatAmount(suggestion.average);
  if (suggestion.period === 'yearly') {
    return `At your average month over the ${span}, ${categoryName} comes to about ${amount} a year.`;
  }
  return `You spent about ${amount} a ${unit} on ${categoryName} over the ${span}.`;
}
