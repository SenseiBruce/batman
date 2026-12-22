import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BudgetService } from './budgetService';
import { Category, Transaction } from '../types';

const food: Category = {
  id: '1',
  name: 'Food & Dining',
  color: '#F87171',
  icon: '🍔',
  budget: 5000,
  rolloverAmount: 200,
  budgetConfig: {
    period: 'monthly',
    rollover: true,
    alerts: { enabled: true, threshold: 80 },
  },
};

function debit(id: string, amount: number, date: string, category = 'Food & Dining'): Transaction {
  return { id, amount, type: 'debit', category, merchant: id, date, isManual: true };
}

describe('BudgetService.getEffectiveBudget', () => {
  it('adds rollover to the base budget', () => {
    expect(BudgetService.getEffectiveBudget(food)).toBe(5200);
  });

  it('treats missing rollover as zero', () => {
    expect(BudgetService.getEffectiveBudget({ ...food, rolloverAmount: undefined })).toBe(5000);
  });
});

describe('BudgetService.calculateSpent', () => {
  // Local dates, so the tests hold in whatever time zone they run in.
  const start = new Date(2026, 7, 1);
  const end = new Date(2026, 7, 31);
  const at = (day: number, hour: number, minute = 0, month = 7) =>
    new Date(2026, month, day, hour, minute).toISOString();

  it('leaves out transactions marked as not spending', () => {
    const txs = [debit('a', 300, at(5, 12)), { ...debit('card-bill', 9000, at(6, 12)), isTransfer: true }];
    expect(BudgetService.calculateSpent(food, txs, start, end)).toBe(300);
  });

  it('sums debit transactions in the category and window', () => {
    const txs = [
      debit('a', 100, at(10, 12)),
      debit('b', 250, at(20, 12)),
      debit('c', 50, at(31, 12, 0, 6)),
      { ...debit('d', 80, at(15, 12)), type: 'credit' as const },
      debit('e', 40, at(12, 12), 'Transport'),
    ];
    expect(BudgetService.calculateSpent(food, txs, start, end)).toBe(350);
  });

  it('counts a payment made just after midnight on the 1st in that month', () => {
    const txs = [debit('a', 120, at(1, 0, 30)), debit('b', 70, at(31, 23, 45, 6))];
    expect(BudgetService.calculateSpent(food, txs, start, end)).toBe(120);
  });

  it('counts the whole last day, though the callers pass its midnight', () => {
    // App and BudgetAnalysisCard build periodEnd as new Date(year, month, 0).
    const txs = [debit('a', 60, at(31, 18)), debit('b', 90, at(1, 0, 15, 8))];
    expect(BudgetService.calculateSpent(food, txs, start, end)).toBe(60);
  });

  it('keeps a date stored without a time on its written day', () => {
    const txs = [
      debit('a', 30, '2026-08-01T00:00:00.000Z'),
      debit('b', 45, '2026-08-31'),
      debit('c', 99, '2026-09-01T00:00:00.000Z'),
      debit('d', 11, '2026-07-31'),
    ];
    expect(BudgetService.calculateSpent(food, txs, start, end)).toBe(75);
  });

  it('skips transactions with an invalid date', () => {
    const txs = [debit('a', 25, 'not a date'), debit('b', 10, at(5, 9))];
    expect(BudgetService.calculateSpent(food, txs, start, end)).toBe(10);
  });
});

describe('BudgetService.calculateRollover', () => {
  it('returns remaining budget when rollover is enabled', () => {
    expect(BudgetService.calculateRollover(food, 1200)).toBe(4000);
  });

  it('returns 0 when rollover is disabled', () => {
    expect(
      BudgetService.calculateRollover({ ...food, budgetConfig: { ...food.budgetConfig!, rollover: false } }, 100)
    ).toBe(0);
  });

  it('carries a negative remainder when overspent', () => {
    expect(BudgetService.calculateRollover(food, 6000)).toBe(-800);
  });
});

describe('BudgetService.getBudgetPeriod', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-19T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses the calendar month by default', () => {
    const { start, end } = BudgetService.getBudgetPeriod();
    expect(start.getDate()).toBe(1);
    expect(end.getMonth()).toBe(start.getMonth());
  });

  it('returns Monday–Sunday for weekly period', () => {
    const { start, end } = BudgetService.getBudgetPeriod({
      period: 'weekly',
      rollover: false,
      alerts: { enabled: false, threshold: 80 },
    });
    expect(start.getDay()).toBe(1);
    expect(end.getDay()).toBe(0);
  });

  it('ends a week that crosses a month end on the right Sunday', () => {
    // Sunday 1 Nov 2026, local noon: the week ran Monday 26 Oct to that Sunday.
    vi.setSystemTime(new Date(2026, 10, 1, 12));
    const { start, end } = BudgetService.getBudgetPeriod({
      period: 'weekly',
      rollover: false,
      alerts: { enabled: false, threshold: 80 },
    });
    expect([start.getFullYear(), start.getMonth(), start.getDate()]).toEqual([2026, 9, 26]);
    expect([end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([2026, 10, 1]);
    expect(end.getHours()).toBe(23);
  });

  it('returns Jan 1–Dec 31 for yearly period', () => {
    const { start, end } = BudgetService.getBudgetPeriod({
      period: 'yearly',
      rollover: false,
      alerts: { enabled: false, threshold: 80 },
    });
    expect(start.getMonth()).toBe(0);
    expect(start.getDate()).toBe(1);
    expect(end.getMonth()).toBe(11);
    expect(end.getDate()).toBe(31);
  });
});

describe('BudgetService.shouldTriggerAlert', () => {
  it('is false when alerts are disabled', () => {
    const cat = { ...food, budgetConfig: { ...food.budgetConfig!, alerts: { enabled: false, threshold: 80 } } };
    expect(BudgetService.shouldTriggerAlert(cat, 5000)).toBe(false);
  });

  it('is true once spend crosses the threshold of effective budget', () => {
    expect(BudgetService.shouldTriggerAlert(food, 4160)).toBe(true);
    expect(BudgetService.shouldTriggerAlert(food, 1000)).toBe(false);
  });
});

describe('BudgetService.getDefaultConfig', () => {
  it('defaults to monthly with 80% alerts', () => {
    expect(BudgetService.getDefaultConfig()).toEqual({
      period: 'monthly',
      rollover: false,
      alerts: { enabled: true, threshold: 80 },
    });
  });
});
