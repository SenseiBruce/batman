/**
 * Decides which budget alerts to send, so each category alerts once per level
 * per budget period (its week, month or year): at its alert threshold
 * (warning, 75% unless set in Budget Settings), at 90% (critical) and over
 * budget. Opening the Dashboard again sends nothing new; a new week, month or
 * year starts fresh.
 */
import type { BudgetPeriod } from './budgetPeriod';
import { DEFAULT_ALERT_THRESHOLD } from './categoryBudget';

export type BudgetAlertLevel = 'warning' | 'critical' | 'over';

const RANK: Record<BudgetAlertLevel, number> = { warning: 1, critical: 2, over: 3 };

export interface BudgetAlertState {
  /**
   * Saves from before per-period alerts: the YYYY-MM month every level in
   * `levels` belongs to. Still read, so monthly alerts already sent are not
   * sent again after the update.
   */
  month?: string;
  /** Highest level already sent for each category id. */
  levels: Record<string, BudgetAlertLevel>;
  /** The period key (see PeriodRange.key) each category's level belongs to. */
  periods?: Record<string, string>;
}

export interface CategorySpend {
  id: string;
  name: string;
  budget: number;
  spent: number;
  alertsEnabled?: boolean;
  /** Names the budget period the spending is for. Defaults to `month`. */
  periodKey?: string;
  period?: BudgetPeriod;
  /** Percentage for the warning alert. Defaults to 75. */
  threshold?: number;
}

export interface BudgetAlert {
  categoryId: string;
  level: BudgetAlertLevel;
  periodKey: string;
  title: string;
  body: string;
}

export const BUDGET_ALERT_STATE_KEY = 'budget_alerts_sent';

const CRITICAL = 90;

/**
 * The alert level for spending against a budget. The warning comes at
 * `threshold` percent; with a threshold of 90 or more there is no separate
 * warning, and the one alert before the budget runs out comes at the
 * threshold as the critical one.
 */
export function budgetAlertLevel(
  spent: number,
  budget: number,
  threshold: number = DEFAULT_ALERT_THRESHOLD
): BudgetAlertLevel | null {
  if (!(budget > 0) || !(spent > 0)) return null;
  if (spent > budget) return 'over';
  const warnAt = Math.min(Math.max(threshold, 1), 100);
  if (warnAt >= CRITICAL) return spent >= (budget * warnAt) / 100 ? 'critical' : null;
  if (spent >= (budget * CRITICAL) / 100) return 'critical';
  if (spent >= (budget * warnAt) / 100) return 'warning';
  return null;
}

/** The current month as YYYY-MM in local time. */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

/** Which period each saved level belongs to, reading older saves too. */
function savedPeriods(previous: BudgetAlertState | null): {
  levels: Record<string, BudgetAlertLevel>;
  periods: Record<string, string>;
} {
  const levels: Record<string, BudgetAlertLevel> = {};
  const periods: Record<string, string> = {};
  if (!previous || !previous.levels) return { levels, periods };
  for (const [id, level] of Object.entries(previous.levels)) {
    const key = previous.periods?.[id] ?? previous.month;
    if (!key) continue;
    levels[id] = level;
    periods[id] = key;
  }
  return { levels, periods };
}

const USED_OF: Record<BudgetPeriod, string> = {
  weekly: "this week's budget",
  monthly: 'budget',
  yearly: "this year's budget",
};

const EXCEEDED: Record<BudgetPeriod, string> = {
  weekly: "this week's budget",
  monthly: 'the budget',
  yearly: "this year's budget",
};

export function decideBudgetAlerts(
  categories: CategorySpend[],
  month: string,
  previous: BudgetAlertState | null,
  formatAmount: (amount: number) => string
): { alerts: BudgetAlert[]; state: BudgetAlertState } {
  const { levels, periods } = savedPeriods(previous);
  const alerts: BudgetAlert[] = [];

  for (const cat of categories) {
    if (cat.alertsEnabled === false) continue;
    const periodKey = cat.periodKey ?? month;
    const level = budgetAlertLevel(cat.spent, cat.budget, cat.threshold);
    if (!level) continue;
    const sent = periods[cat.id] === periodKey ? levels[cat.id] : undefined;
    if (sent && RANK[sent] >= RANK[level]) continue;

    const period = cat.period ?? 'monthly';
    const percent = Math.round((cat.spent / cat.budget) * 100);
    const body =
      level === 'over'
        ? `You have exceeded ${EXCEEDED[period]} by ${formatAmount(cat.spent - cat.budget)}`
        : level === 'critical'
          ? `Critical: ${percent}% of ${USED_OF[period]} used`
          : `Warning: ${percent}% of ${USED_OF[period]} used`;
    alerts.push({ categoryId: cat.id, level, periodKey, title: `${cat.name} Budget Alert`, body });
    levels[cat.id] = level;
    periods[cat.id] = periodKey;
  }

  return { alerts, state: { levels, periods } };
}

/**
 * The state to save after trying to send alerts: only the alerts that were
 * actually scheduled count as sent, so one held back (for example while
 * notifications are turned off) is tried again on the next check.
 */
export function recordSentAlerts(
  previous: BudgetAlertState | null,
  sent: BudgetAlert[]
): BudgetAlertState {
  const { levels, periods } = savedPeriods(previous);
  for (const alert of sent) {
    levels[alert.categoryId] = alert.level;
    periods[alert.categoryId] = alert.periodKey;
  }
  return { levels, periods };
}
