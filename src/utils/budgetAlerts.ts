/**
 * Decides which budget alerts to send, so each category alerts once per level
 * per month: at 75% (warning), 90% (critical) and over budget. Opening the
 * Dashboard again, or looking back at an earlier month, sends nothing new.
 */
export type BudgetAlertLevel = 'warning' | 'critical' | 'over';

const RANK: Record<BudgetAlertLevel, number> = { warning: 1, critical: 2, over: 3 };

export interface BudgetAlertState {
  /** YYYY-MM the levels belong to. */
  month: string;
  /** Highest level already sent for each category id. */
  levels: Record<string, BudgetAlertLevel>;
}

export interface CategorySpend {
  id: string;
  name: string;
  budget: number;
  spent: number;
  alertsEnabled?: boolean;
}

export interface BudgetAlert {
  categoryId: string;
  level: BudgetAlertLevel;
  title: string;
  body: string;
}

export const BUDGET_ALERT_STATE_KEY = 'budget_alerts_sent';

export function budgetAlertLevel(spent: number, budget: number): BudgetAlertLevel | null {
  if (!(budget > 0) || !(spent > 0)) return null;
  if (spent > budget) return 'over';
  if (spent >= budget * 0.9) return 'critical';
  if (spent >= budget * 0.75) return 'warning';
  return null;
}

/** The current month as YYYY-MM in local time. */
export function currentMonth(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function decideBudgetAlerts(
  categories: CategorySpend[],
  month: string,
  previous: BudgetAlertState | null,
  formatAmount: (amount: number) => string
): { alerts: BudgetAlert[]; state: BudgetAlertState } {
  const levels: Record<string, BudgetAlertLevel> =
    previous && previous.month === month ? { ...previous.levels } : {};
  const alerts: BudgetAlert[] = [];

  for (const cat of categories) {
    if (cat.alertsEnabled === false) continue;
    const level = budgetAlertLevel(cat.spent, cat.budget);
    if (!level) continue;
    const sent = levels[cat.id];
    if (sent && RANK[sent] >= RANK[level]) continue;

    const percent = Math.round((cat.spent / cat.budget) * 100);
    const body =
      level === 'over'
        ? `You have exceeded the budget by ${formatAmount(cat.spent - cat.budget)}`
        : level === 'critical'
          ? `Critical: ${percent}% of budget used`
          : `Warning: ${percent}% of budget used`;
    alerts.push({ categoryId: cat.id, level, title: `${cat.name} Budget Alert`, body });
    levels[cat.id] = level;
  }

  return { alerts, state: { month, levels } };
}

/**
 * The state to save after trying to send alerts: only the alerts that were
 * actually scheduled count as sent, so one held back (for example while
 * notifications are turned off) is tried again on the next check.
 */
export function recordSentAlerts(
  previous: BudgetAlertState | null,
  month: string,
  sent: BudgetAlert[]
): BudgetAlertState {
  const levels: Record<string, BudgetAlertLevel> =
    previous && previous.month === month ? { ...previous.levels } : {};
  for (const alert of sent) levels[alert.categoryId] = alert.level;
  return { month, levels };
}
