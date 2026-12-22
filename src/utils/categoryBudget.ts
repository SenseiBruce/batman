import { Category, Transaction } from '../types';
import { localMonth } from './localDate';
import { isSpending } from './spending';
import type { CategorySpend } from './budgetAlerts';
import {
  BudgetPeriod,
  budgetPeriodOf,
  monthlyShare,
  periodRange,
  PeriodRange,
  spentInPeriod,
} from './budgetPeriod';

/** Alert level used when a category has no saved budget settings (as before). */
export const DEFAULT_ALERT_THRESHOLD = 75;

/**
 * Whether a category sends budget alerts. The Dashboard's Alerts tick and
 * Budget Settings' Spending Alerts switch both count: either one off is off.
 */
export function alertsOn(category: Pick<Category, 'alertsEnabled' | 'budgetConfig'>): boolean {
  return category.alertsEnabled !== false && category.budgetConfig?.alerts?.enabled !== false;
}

/** The percentage at which a category's first alert fires. */
export function alertThreshold(category: Pick<Category, 'budgetConfig'>): number {
  const threshold = category.budgetConfig?.alerts?.threshold;
  return typeof threshold === 'number' && threshold > 0 && threshold <= 100
    ? threshold
    : DEFAULT_ALERT_THRESHOLD;
}

/**
 * The budget a category has for its own current period. A weekly or yearly
 * budget includes the amount carried over from the period before (when
 * Rollover is on); a monthly one stays the plain budget, as the Dashboard
 * always showed it.
 */
export function periodBudget(category: Category): number {
  if (budgetPeriodOf(category) === 'monthly') return category.budget;
  return category.budget + (category.budgetConfig?.rollover ? category.rolloverAmount || 0 : 0);
}

export interface CategoryPeriodSpend {
  range: PeriodRange;
  spent: number;
  budget: number;
}

/** A category's spending and budget for its own period containing `today`. */
export function currentPeriodSpend(
  category: Category,
  transactions: Transaction[],
  today: string
): CategoryPeriodSpend {
  const range = periodRange(budgetPeriodOf(category), today);
  return {
    range,
    spent: spentInPeriod(category.name, transactions, range),
    budget: periodBudget(category),
  };
}

export interface CategoryBudgetView {
  period: BudgetPeriod;
  spent: number;
  budget: number;
  /**
   * 'own' when the numbers are for the category's own period (this week,
   * this year, or the month for a monthly budget); 'month-share' when a
   * weekly or yearly budget is shown as its share of another month.
   */
  basis: 'own' | 'month-share';
}

/**
 * What the Dashboard shows for one category while `month` is open. A
 * monthly budget is that month's spending. A weekly or yearly budget shows
 * this week or this year while the current month is open, so overspending
 * shows up early, and its share of the month for any other month.
 */
export function categoryBudgetView(
  category: Category,
  transactions: Transaction[],
  month: string,
  today: string
): CategoryBudgetView {
  const period = budgetPeriodOf(category);
  if (period !== 'monthly' && month === today.slice(0, 7)) {
    const { spent, budget } = currentPeriodSpend(category, transactions, today);
    return { period, spent, budget, basis: 'own' };
  }
  const spent = transactions
    .filter((t) => t.category === category.name && isSpending(t) && localMonth(t.date) === month)
    .reduce((sum, t) => sum + t.amount, 0);
  return {
    period,
    spent,
    budget: monthlyShare(category, month),
    basis: period === 'monthly' ? 'own' : 'month-share',
  };
}

/**
 * Alert inputs for every category, each for its own current period
 * containing `today`, so a weekly budget alerts on this week's spending
 * whatever month the Dashboard shows.
 */
export function currentAlertInputs(
  categories: Category[],
  transactions: Transaction[],
  today: string
): CategorySpend[] {
  return categories.map((cat) => {
    const { range, spent, budget } = currentPeriodSpend(cat, transactions, today);
    return {
      id: cat.id,
      name: cat.name,
      budget,
      spent,
      alertsEnabled: alertsOn(cat),
      period: range.period,
      periodKey: range.key,
      threshold: alertThreshold(cat),
    };
  });
}
