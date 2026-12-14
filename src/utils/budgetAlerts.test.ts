import { describe, expect, it } from 'vitest';
import {
  budgetAlertLevel,
  currentMonth,
  decideBudgetAlerts,
  recordSentAlerts,
} from './budgetAlerts';

const fmt = (n: number) => `Rs ${n}`;
const food = (spent: number, budget = 1000) => ({ id: 'food', name: 'Food', budget, spent });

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
    expect(jan.state).toEqual({ month: '2027-01', levels: { food: 'warning' } });
  });

  it('respects categories with alerts turned off', () => {
    const res = decideBudgetAlerts([{ ...food(1200), alertsEnabled: false }], '2026-12', null, fmt);
    expect(res.alerts).toHaveLength(0);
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
    const state = recordSentAlerts(null, '2026-12', foodAlert);
    expect(state).toEqual({ month: '2026-12', levels: { food: 'warning' } });

    const again = decideBudgetAlerts([food(800), gym], '2026-12', state, fmt);
    expect(again.alerts.map((a) => a.categoryId)).toEqual(['gym']);
  });

  it("drops last month's levels", () => {
    const state = recordSentAlerts({ month: '2026-11', levels: { food: 'over' } }, '2026-12', []);
    expect(state).toEqual({ month: '2026-12', levels: {} });
  });
});
