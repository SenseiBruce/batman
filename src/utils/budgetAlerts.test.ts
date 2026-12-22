import { describe, expect, it } from 'vitest';
import {
  budgetAlertLevel,
  currentMonth,
  decideBudgetAlerts,
  recordSentAlerts,
} from './budgetAlerts';

const fmt = (n: number) => `Rs ${n}`;
const food = (spent: number, budget = 1000) => ({ id: 'food', name: 'Food', budget, spent });
const weeklyFood = (spent: number, week: string, threshold = 80) => ({
  ...food(spent),
  period: 'weekly' as const,
  periodKey: week,
  threshold,
});

describe('budgetAlertLevel', () => {
  it('maps spending to levels', () => {
    expect(budgetAlertLevel(500, 1000)).toBeNull();
    expect(budgetAlertLevel(750, 1000)).toBe('warning');
    expect(budgetAlertLevel(900, 1000)).toBe('critical');
    expect(budgetAlertLevel(1000, 1000)).toBe('critical');
    expect(budgetAlertLevel(1001, 1000)).toBe('over');
  });

  it('skips categories with no budget', () => {
    expect(budgetAlertLevel(200, 0)).toBeNull();
    expect(budgetAlertLevel(0, 1000)).toBeNull();
  });

  it('warns at the threshold set in Budget Settings', () => {
    expect(budgetAlertLevel(750, 1000, 80)).toBeNull();
    expect(budgetAlertLevel(800, 1000, 80)).toBe('warning');
    expect(budgetAlertLevel(500, 1000, 50)).toBe('warning');
    expect(budgetAlertLevel(900, 1000, 50)).toBe('critical');
  });

  it('makes a threshold of 90% or more the one alert before the budget runs out', () => {
    expect(budgetAlertLevel(920, 1000, 95)).toBeNull();
    expect(budgetAlertLevel(950, 1000, 95)).toBe('critical');
    expect(budgetAlertLevel(1000, 1000, 100)).toBe('critical');
    expect(budgetAlertLevel(1001, 1000, 100)).toBe('over');
  });
});

describe('decideBudgetAlerts', () => {
  it('alerts once per level and stays quiet when nothing rose', () => {
    const first = decideBudgetAlerts([food(800)], '2026-12', null, fmt);
    expect(first.alerts).toHaveLength(1);
    expect(first.alerts[0].body).toBe('Warning: 80% of budget used');

    const again = decideBudgetAlerts([food(820)], '2026-12', first.state, fmt);
    expect(again.alerts).toHaveLength(0);

    const over = decideBudgetAlerts([food(1200)], '2026-12', again.state, fmt);
    expect(over.alerts.map((a) => a.level)).toEqual(['over']);
    expect(over.alerts[0].body).toBe('You have exceeded the budget by Rs 200');
  });

  it('starts fresh in a new month', () => {
    const dec = decideBudgetAlerts([food(1200)], '2026-12', null, fmt);
    const jan = decideBudgetAlerts([food(800)], '2027-01', dec.state, fmt);
    expect(jan.alerts.map((a) => a.level)).toEqual(['warning']);
    expect(jan.state).toEqual({ levels: { food: 'warning' }, periods: { food: '2027-01' } });
  });

  it('respects categories with alerts turned off', () => {
    const res = decideBudgetAlerts([{ ...food(1200), alertsEnabled: false }], '2026-12', null, fmt);
    expect(res.alerts).toHaveLength(0);
  });

  it('alerts a weekly budget once per week, in weekly words', () => {
    const first = decideBudgetAlerts([weeklyFood(850, '2026-12-21')], '2026-12', null, fmt);
    expect(first.alerts).toEqual([
      {
        categoryId: 'food',
        level: 'warning',
        periodKey: '2026-12-21',
        title: 'Food Budget Alert',
        body: "Warning: 85% of this week's budget used",
      },
    ]);

    const sameWeek = decideBudgetAlerts([weeklyFood(860, '2026-12-21')], '2026-12', first.state, fmt);
    expect(sameWeek.alerts).toHaveLength(0);

    const over = decideBudgetAlerts([weeklyFood(1100, '2026-12-21')], '2026-12', first.state, fmt);
    expect(over.alerts[0].body).toBe("You have exceeded this week's budget by Rs 100");

    // Same month, next week: the weekly budget starts again.
    const nextWeek = decideBudgetAlerts([weeklyFood(850, '2026-12-28')], '2026-12', over.state, fmt);
    expect(nextWeek.alerts.map((a) => a.level)).toEqual(['warning']);
  });

  it('reads alerts saved before per-period alerts, so none repeat', () => {
    const old = { month: '2026-12', levels: { food: 'warning' as const } };
    expect(decideBudgetAlerts([food(800)], '2026-12', old, fmt).alerts).toHaveLength(0);
    expect(decideBudgetAlerts([food(950)], '2026-12', old, fmt).alerts[0].level).toBe('critical');
    // A category that just became weekly is not held back by its old monthly level.
    expect(decideBudgetAlerts([weeklyFood(850, '2026-12-21')], '2026-12', old, fmt).alerts).toHaveLength(1);
  });
});

describe('currentMonth', () => {
  it('formats local year and month', () => {
    expect(currentMonth(new Date(2026, 0, 5))).toBe('2026-01');
  });
});

describe('recordSentAlerts', () => {
  it('only marks alerts that were scheduled, so a held-back one is tried again', () => {
    const gym = { id: 'gym', name: 'Gym', budget: 500, spent: 600 };
    const first = decideBudgetAlerts([food(800), gym], '2026-12', null, fmt);
    const foodAlert = first.alerts.filter((a) => a.categoryId === 'food');
    const state = recordSentAlerts(null, foodAlert);
    expect(state).toEqual({ levels: { food: 'warning' }, periods: { food: '2026-12' } });

    const again = decideBudgetAlerts([food(800), gym], '2026-12', state, fmt);
    expect(again.alerts.map((a) => a.categoryId)).toEqual(['gym']);
  });

  it("lets last month's levels lapse", () => {
    const state = recordSentAlerts({ month: '2026-11', levels: { food: 'over' } }, []);
    expect(state).toEqual({ levels: { food: 'over' }, periods: { food: '2026-11' } });
    expect(decideBudgetAlerts([food(800)], '2026-12', state, fmt).alerts).toHaveLength(1);
  });
});
