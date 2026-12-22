import { Category, Transaction } from '../types';
import { BudgetService } from '../services/budgetService';
import { BudgetPeriod, budgetPeriodOf, periodRange, previousPeriod, spentInPeriod } from './budgetPeriod';

/** The period (PeriodRange.key) each kind of budget last rolled over in. */
export type RolloverMarks = Partial<Record<BudgetPeriod, string>>;

export const ROLLOVER_MARKS_KEY = 'budget_rollover_marks';
/** Where the monthly mark lived before weekly and yearly budgets rolled over. */
export const LEGACY_ROLLOVER_MONTH_KEY = 'last_rollover_month';

const PERIODS: BudgetPeriod[] = ['weekly', 'monthly', 'yearly'];

/**
 * Carries each budget's leftover (or overspend) into its next period. A
 * category with Rollover on gets a new carried amount when a new week, month
 * or year (its own period) has started since the last check, worked out from
 * the period just ended. Returns the categories (the same array when nothing
 * changed), the marks to save, and whether any category changed.
 */
export function applyRollovers(
  categories: Category[],
  transactions: Transaction[],
  marks: RolloverMarks,
  today: string
): { categories: Category[]; marks: RolloverMarks; changed: boolean } {
  const nextMarks: RolloverMarks = { ...marks };
  const due = new Set<BudgetPeriod>();
  for (const period of PERIODS) {
    const key = periodRange(period, today).key;
    if (marks[period] !== key) due.add(period);
    nextMarks[period] = key;
  }

  let changed = false;
  const updated = categories.map((cat) => {
    const period = budgetPeriodOf(cat);
    if (!cat.budgetConfig?.rollover || !due.has(period)) return cat;
    const ended = previousPeriod(periodRange(period, today));
    const spent = spentInPeriod(cat.name, transactions, ended);
    const rolloverAmount = BudgetService.calculateRollover(cat, spent);
    if (rolloverAmount === (cat.rolloverAmount || 0)) return cat;
    changed = true;
    return { ...cat, rolloverAmount };
  });

  return { categories: changed ? updated : categories, marks: nextMarks, changed };
}
