import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import {
  categoryTrendRows,
  compareWithUsual,
  describePace,
  recentMonths,
  spendingByCategoryMonth,
  topCategories,
} from './categoryTrends';

type Tx = Pick<Transaction, 'amount' | 'category' | 'date' | 'type' | 'isTransfer'>;
const spend = (date: string, category: string, amount: number, extra: Partial<Tx> = {}): Tx => ({
  date,
  category,
  amount,
  type: 'debit',
  ...extra,
});
const fmt = (n: number) => `₹${n}`;

// Today is 16 December 2026 (local time): just over half of a 31-day month has gone.
const now = new Date(2026, 11, 16, 12, 0, 0);

describe('recentMonths', () => {
  it('ends with this month and crosses the year', () => {
    expect(recentMonths(new Date(2027, 0, 10), 3)).toEqual(['2026-11', '2026-12', '2027-01']);
  });
});

describe('spendingByCategoryMonth', () => {
  it('counts spending only, by local month', () => {
    const totals = spendingByCategoryMonth(
      [
        spend('2026-12-01', 'Food', 100),
        spend('2026-12-02', 'Food', 50.5),
        spend('2026-12-03', 'Food', 999, { type: 'credit' }),
        spend('2026-12-03', 'Bills', 5000, { isTransfer: true }),
        spend('2026-06-01', 'Food', 70),
      ],
      ['2026-11', '2026-12'],
    );
    expect(totals).toEqual({ Food: { '2026-12': 150.5 } });
  });
});

describe('topCategories and categoryTrendRows', () => {
  const txs = [
    spend('2026-10-05', 'Food', 300),
    spend('2026-11-05', 'Rent', 1000),
    spend('2026-12-05', 'Fun', 50),
    spend('2026-12-06', 'Travel', 400),
  ];
  const months = ['2026-10', '2026-11', '2026-12'];

  it('picks the biggest categories', () => {
    expect(topCategories(txs, months, 2)).toEqual(['Rent', 'Travel']);
  });

  it('gives a row for every month, with 0 for months without spending', () => {
    expect(categoryTrendRows(txs, months, ['Food'], (m) => m.slice(5))).toEqual([
      { month: '10', Food: 300 },
      { month: '11', Food: 0 },
      { month: '12', Food: 0 },
    ]);
  });
});

describe('compareWithUsual', () => {
  it('marks a category already over its usual month', () => {
    const { rows, monthsCompared } = compareWithUsual(
      [
        spend('2026-09-10', 'Food', 1000),
        spend('2026-10-10', 'Food', 1000),
        spend('2026-11-10', 'Food', 1000),
        spend('2026-12-10', 'Food', 1200),
      ],
      now,
    );
    expect(monthsCompared).toBe(3);
    expect(rows).toEqual([
      { category: 'Food', thisMonth: 1200, usual: 1000, percentOfUsual: 120, status: 'above' },
    ]);
    expect(describePace(rows[0], fmt)).toBe('Already ₹200 over your usual month');
  });

  it('tells faster than usual, about usual and below usual apart', () => {
    const history = ['2026-09-10', '2026-10-10', '2026-11-10'].flatMap((d) => [
      spend(d, 'Fun', 1000),
      spend(d, 'Food', 1000),
      spend(d, 'Fuel', 1000),
    ]);
    const { rows } = compareWithUsual(
      [
        ...history,
        spend('2026-12-01', 'Fun', 900), // 90% at mid-month
        spend('2026-12-01', 'Food', 500), // about half
        spend('2026-12-01', 'Fuel', 100), // 10%
      ],
      now,
    );
    const byName = Object.fromEntries(rows.map((r) => [r.category, r.status]));
    expect(byName).toEqual({ Fun: 'ahead', Food: 'steady', Fuel: 'lower' });
    expect(rows.map((r) => r.category)).toEqual(['Fun', 'Food', 'Fuel']);
  });

  it('does not call spending low early in the month', () => {
    const { rows } = compareWithUsual(
      [spend('2026-11-10', 'Food', 1000), spend('2026-12-01', 'Food', 10)],
      new Date(2026, 11, 3, 12),
    );
    expect(rows[0].status).toBe('steady');
  });

  it('averages only months with spending, so a new user is not compared with empty months', () => {
    const { rows, monthsCompared } = compareWithUsual(
      [spend('2026-11-10', 'Food', 800), spend('2026-12-10', 'Food', 100)],
      now,
    );
    expect(monthsCompared).toBe(1);
    expect(rows[0].usual).toBe(800);
  });

  it('marks a category new when nothing was spent on it before', () => {
    const { rows } = compareWithUsual(
      [spend('2026-11-10', 'Food', 800), spend('2026-12-10', 'Gifts', 300)],
      now,
    );
    const gifts = rows.find((r) => r.category === 'Gifts')!;
    expect(gifts).toMatchObject({ status: 'new', usual: 0, percentOfUsual: null });
    expect(describePace(gifts, fmt)).toBe('Nothing here in the months before');
    // Food has a usual month but nothing yet this month, past mid-month: below usual.
    expect(rows.find((r) => r.category === 'Food')).toMatchObject({ thisMonth: 0, status: 'lower' });
  });

  it('has no rows and no usual with no spending at all', () => {
    expect(compareWithUsual([], now)).toEqual({ rows: [], monthFraction: 16 / 31, monthsCompared: 0 });
  });
});
