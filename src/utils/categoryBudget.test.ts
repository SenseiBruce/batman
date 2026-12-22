import { describe, expect, it } from 'vitest';
import type { Category, Transaction } from '../types';
import {
  alertsOn,
  alertThreshold,
  categoryBudgetView,
  currentAlertInputs,
  periodBudget,
} from './categoryBudget';

const debit = (id: string, amount: number, date: string, category = 'Food'): Transaction => ({
  id,
  amount,
  type: 'debit',
  category,
  merchant: id,
  date,
  isManual: true,
});

const food = (over: Partial<Category> = {}, period: 'weekly' | 'monthly' | 'yearly' = 'weekly'): Category => ({
  id: 'food',
  name: 'Food',
  color: '#fff',
  icon: '🍔',
  budget: 1000,
  budgetConfig: { period, rollover: false, alerts: { enabled: true, threshold: 80 } },
  ...over,
});

// Tuesday 22 Dec 2026; the week runs 21-27 Dec.
const today = '2026-12-22';
const txs = [
  debit('early-dec', 2000, '2026-12-03T12:00:00'),
  debit('last-sun', 300, '2026-12-20T12:00:00'),
  debit('this-mon', 400, '2026-12-21T12:00:00'),
  debit('this-tue', 450, '2026-12-22T12:00:00'),
  debit('nov', 100, '2026-11-20T12:00:00'),
];

describe('alert settings', () => {
  it('needs both switches on', () => {
    expect(alertsOn(food())).toBe(true);
    expect(alertsOn(food({ alertsEnabled: false }))).toBe(false);
    expect(
      alertsOn(food({ budgetConfig: { period: 'weekly', rollover: false, alerts: { enabled: false, threshold: 80 } } }))
    ).toBe(false);
    expect(alertsOn({ alertsEnabled: undefined, budgetConfig: undefined })).toBe(true);
  });

  it('uses the saved threshold, or 75 when nothing is saved', () => {
    expect(alertThreshold(food())).toBe(80);
    expect(alertThreshold({ budgetConfig: undefined })).toBe(75);
  });
});

describe('periodBudget', () => {
  it('adds the carried-over amount to a weekly budget only while rollover is on', () => {
    const weekly = food({ rolloverAmount: 150 });
    expect(periodBudget(weekly)).toBe(1000);
    expect(
      periodBudget({ ...weekly, budgetConfig: { ...weekly.budgetConfig!, rollover: true } })
    ).toBe(1150);
  });

  it('leaves a monthly budget as the Dashboard always showed it', () => {
    expect(periodBudget(food({ rolloverAmount: 150 }, 'monthly'))).toBe(1000);
  });
});

describe('categoryBudgetView', () => {
  it("shows this week's spending for a weekly budget in the current month", () => {
    expect(categoryBudgetView(food(), txs, '2026-12', today)).toEqual({
      period: 'weekly',
      spent: 850,
      budget: 1000,
      basis: 'own',
    });
  });

  it("shows a weekly budget's share of another month", () => {
    expect(categoryBudgetView(food(), txs, '2026-11', today)).toEqual({
      period: 'weekly',
      spent: 100,
      budget: Math.round((1000 / 7) * 30 * 100) / 100,
      basis: 'month-share',
    });
  });

  it('keeps a monthly budget on the open month', () => {
    expect(categoryBudgetView(food({}, 'monthly'), txs, '2026-12', today)).toEqual({
      period: 'monthly',
      spent: 3150,
      budget: 1000,
      basis: 'own',
    });
  });
});

describe('currentAlertInputs', () => {
  it('gives each category its own period, key and threshold', () => {
    const monthly = { ...food({}, 'monthly'), id: 'm', name: 'Food' };
    const [weekly, month] = currentAlertInputs([food(), monthly], txs, today);
    expect(weekly).toMatchObject({
      id: 'food',
      spent: 850,
      budget: 1000,
      period: 'weekly',
      periodKey: '2026-12-21',
      threshold: 80,
      alertsEnabled: true,
    });
    expect(month).toMatchObject({ id: 'm', spent: 3150, period: 'monthly', periodKey: '2026-12' });
  });
});
