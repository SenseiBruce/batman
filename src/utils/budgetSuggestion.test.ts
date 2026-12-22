import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { budgetSuggestionText, roundUpBudget, suggestBudget } from './budgetSuggestion';

const debit = (id: string, amount: number, date: string, category = 'Food'): Transaction => ({
  id,
  amount,
  type: 'debit',
  category,
  merchant: id,
  date,
  isManual: true,
});

// Tuesday 22 Dec 2026. Finished months: Nov, Oct, Sep. Finished weeks end Sun 20 Dec.
const today = '2026-12-22';
const fmt = (n: number) => `₹${n}`;

describe('roundUpBudget', () => {
  it('rounds up to a step that suits the size', () => {
    expect(roundUpBudget(0)).toBe(0);
    expect(roundUpBudget(-5)).toBe(0);
    expect(roundUpBudget(42)).toBe(50);
    expect(roundUpBudget(40)).toBe(40);
    expect(roundUpBudget(420)).toBe(450);
    expect(roundUpBudget(4230)).toBe(4300);
    expect(roundUpBudget(42300)).toBe(42500);
    expect(roundUpBudget(123456)).toBe(124000);
  });
});

describe('suggestBudget', () => {
  const months = [
    debit('a', 3000, '2026-09-10T12:00:00'),
    debit('b', 4000, '2026-10-10T12:00:00'),
    debit('c', 5000, '2026-11-10T12:00:00'),
    debit('d', 1000, '2026-11-20T12:00:00'),
    debit('e', 9999, '2026-12-05T12:00:00'), // this month: not finished, left out
    debit('f', 7777, '2026-11-15T12:00:00', 'Rent'), // another category
    debit('g', 100, '2026-08-01T12:00:00', 'Rent'), // tracking started 1 Aug
  ];

  it('averages the last three finished months for a monthly budget', () => {
    const s = suggestBudget('Food', months, 'monthly', today)!;
    expect(s).toMatchObject({ period: 'monthly', count: 3, unit: 'month' });
    expect(s.average).toBeCloseTo((3000 + 4000 + 6000) / 3, 2);
    expect(s.amount).toBe(4400);
  });

  it('only counts months since tracking started', () => {
    const recent = [debit('a', 2000, '2026-10-15T12:00:00'), debit('b', 3000, '2026-11-15T12:00:00')];
    // October started before the first transaction (15 Oct), so only November counts.
    const s = suggestBudget('Food', recent, 'monthly', today)!;
    expect(s.count).toBe(1);
    expect(s.average).toBe(3000);
  });

  it('gives nothing before a whole month has been tracked', () => {
    expect(suggestBudget('Food', [debit('a', 2000, '2026-12-02T12:00:00')], 'monthly', today)).toBeNull();
    expect(suggestBudget('Food', [], 'monthly', today)).toBeNull();
  });

  it('averages the last eight finished Monday-to-Sunday weeks for a weekly budget', () => {
    const weeks = [
      debit('start', 1, '2026-10-01T12:00:00', 'Other'),
      debit('a', 700, '2026-12-14T12:00:00'), // week of 14 Dec
      debit('b', 100, '2026-12-20T23:30:00'), // Sunday: same week
      debit('c', 800, '2026-11-02T12:00:00'), // Monday 2 Nov: the seventh week back
      debit('d', 500, '2026-10-20T12:00:00'), // more than eight weeks back
      debit('e', 999, '2026-12-21T12:00:00'), // this week: not finished
    ];
    const s = suggestBudget('Food', weeks, 'weekly', today)!;
    expect(s).toMatchObject({ count: 8, unit: 'week' });
    expect(s.average).toBe(200); // (800 + 800) / 8
    expect(s.amount).toBe(200);
  });

  it('makes a yearly budget from up to twelve average months', () => {
    const s = suggestBudget('Food', months, 'yearly', today)!;
    // Tracking started 1 Aug: Aug-Nov are four finished months.
    expect(s).toMatchObject({ period: 'yearly', count: 4, unit: 'month' });
    expect(s.average).toBe(((3000 + 4000 + 6000) / 4) * 12);
    expect(s.amount).toBe(39000);
  });

  it('suggests zero when nothing was spent in the category', () => {
    const s = suggestBudget('Travel', months, 'monthly', today)!;
    expect(s.average).toBe(0);
    expect(s.amount).toBe(0);
  });

  it('leaves out income and payments marked Not counted', () => {
    const s = suggestBudget(
      'Food',
      [
        debit('a', 1000, '2026-11-10T12:00:00'),
        { ...debit('b', 5000, '2026-11-11T12:00:00'), type: 'credit' },
        { ...debit('c', 5000, '2026-11-12T12:00:00'), isTransfer: true },
        debit('start', 1, '2026-11-01T00:00:00.000Z', 'Other'),
      ],
      'monthly',
      today
    )!;
    expect(s.count).toBe(1);
    expect(s.average).toBe(1000);
  });
});

describe('budgetSuggestionText', () => {
  it('says what the amount is based on', () => {
    expect(
      budgetSuggestionText({ period: 'monthly', average: 4333.33, amount: 4400, count: 3, unit: 'month' }, 'Food', fmt)
    ).toBe('You spent about ₹4333.33 a month on Food over the last 3 months.');
    expect(
      budgetSuggestionText({ period: 'weekly', average: 200, amount: 200, count: 1, unit: 'week' }, 'Food', fmt)
    ).toBe('You spent about ₹200 a week on Food over the last week.');
    expect(
      budgetSuggestionText({ period: 'yearly', average: 39000, amount: 39000, count: 4, unit: 'month' }, 'Food', fmt)
    ).toBe('At your average month over the last 4 months, Food comes to about ₹39000 a year.');
    expect(
      budgetSuggestionText({ period: 'monthly', average: 0, amount: 0, count: 3, unit: 'month' }, 'Travel', fmt)
    ).toBe('Nothing spent on Travel in the last 3 months.');
  });
});
