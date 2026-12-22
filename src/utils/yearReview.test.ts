import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { buildYearReview, changeFromLastYear, yearReviewShareText, yearsWithData } from './yearReview';

const tx = (id: string, amount: number, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  amount,
  type: 'debit',
  category: 'Food',
  merchant: 'Swiggy',
  date,
  isManual: true,
  ...extra,
});

const fmt = (n: number) => `₹${n}`;

const txs: Transaction[] = [
  tx('old', 900, '2025-01-03T10:00:00'),
  tx('old2', 100, '2025-03-10T10:00:00'),
  tx('late-old', 5000, '2025-11-10T10:00:00'),
  tx('a', 200, '2026-01-05T10:00:00'),
  tx('b', 300, '2026-01-20T10:00:00', { merchant: 'SWIGGY ' }),
  tx('c', 1500, '2026-02-10T10:00:00', { category: 'Shopping', merchant: 'Amazon' }),
  tx('d', 400, '2026-03-02T10:00:00', { category: 'Travel', merchant: 'Uber' }),
  tx('salary', 10000, '2026-01-01T10:00:00', { type: 'credit', category: 'Income', merchant: 'Employer' }),
  tx('move', 7000, '2026-02-01T10:00:00', { isTransfer: true, merchant: 'Card bill' }),
  tx('future', 999, '2026-04-02T10:00:00'),
];

describe('yearsWithData', () => {
  it('lists years with any transaction, newest first', () => {
    expect(yearsWithData(txs)).toEqual([2026, 2025]);
    expect(yearsWithData([])).toEqual([]);
  });
});

describe('buildYearReview', () => {
  const review = buildYearReview(txs, 2026, '2026-03-15');

  it('adds up spending and income up to today, leaving out Not counted payments', () => {
    expect(review.spent).toBe(2400);
    expect(review.income).toBe(10000);
    expect(review.saved).toBe(7600);
    expect(review.savingsRate).toBe(76);
    expect(review.paymentCount).toBe(4);
  });

  it('splits the year by month and finds the highlights', () => {
    expect(review.months).toHaveLength(12);
    expect(review.months.slice(0, 4).map((m) => m.spent)).toEqual([500, 1500, 400, 0]);
    expect(review.trackedMonths).toBe(3);
    expect(review.averageMonth).toBe(800);
    expect(review.busiestMonth).toEqual({ month: '2026-02', spent: 1500 });
    // March is still running, so the quietest finished month is January.
    expect(review.quietestMonth).toEqual({ month: '2026-01', spent: 500 });
    expect(review.biggest?.id).toBe('c');
  });

  it('ranks categories and merchants, merging names that differ only in case', () => {
    expect(review.topCategories.map((c) => c.name)).toEqual(['Shopping', 'Food', 'Travel']);
    expect(review.topCategories[0].share).toBeCloseTo(62.5);
    expect(review.topMerchants[0]).toEqual({ name: 'Amazon', amount: 1500, count: 1 });
    expect(review.topMerchants[1]).toEqual({ name: 'Swiggy', amount: 500, count: 2 });
  });

  it('compares with the same stretch of last year', () => {
    expect(review.previousYearSpent).toBe(1000);
    expect(changeFromLastYear(review)).toBe(140);
    const full = buildYearReview(txs, 2025, '2026-03-15');
    expect(full.spent).toBe(6000);
    expect(full.previousYearSpent).toBeNull(); // tracking began in 2025
  });

  it('skips the comparison when tracking began part-way through last year', () => {
    const lateStart = txs.filter((t) => !t.id.startsWith('old'));
    expect(buildYearReview(lateStart, 2026, '2026-03-15').previousYearSpent).toBeNull();
  });

  it('does not call a part-tracked first month quiet', () => {
    const r = buildYearReview([tx('x', 50, '2026-05-20T10:00:00'), tx('y', 900, '2026-06-03T10:00:00'), tx('z', 800, '2026-07-03T10:00:00')], 2026, '2026-08-10');
    expect(r.quietestMonth).toEqual({ month: '2026-07', spent: 800 });
  });

  it('is empty for a year with nothing', () => {
    const r = buildYearReview(txs, 2024, '2026-03-15');
    expect(r.spent).toBe(0);
    expect(r.trackedMonths).toBe(0);
    expect(r.busiestMonth).toBeNull();
    expect(r.biggest).toBeNull();
    expect(r.savingsRate).toBeNull();
  });
});

describe('yearReviewShareText', () => {
  it('sums up the year in a few lines', () => {
    const text = yearReviewShareText(buildYearReview(txs, 2026, '2026-03-15'), fmt, '2026-03-15');
    expect(text).toBe(
      [
        'My 2026 so far with Jarvis',
        'Spent ₹2400 across 4 payments',
        'Income ₹10000 · saved ₹7600 (76% of income)',
        '140% more than 2025 by this date',
        'Top category: Shopping (63%)',
        'Top merchant: Amazon (₹1500)',
        'Biggest month: February (₹1500)',
      ].join('\n'),
    );
  });

  it('says when spending was more than income', () => {
    const r = buildYearReview([tx('i', 100, '2026-01-02T10:00:00', { type: 'credit' }), tx('s', 300, '2026-01-03T10:00:00')], 2026, '2027-01-05');
    const text = yearReviewShareText(r, fmt, '2027-01-05');
    expect(text.split('\n')[0]).toBe('My 2026 with Jarvis');
    expect(text).toContain('spent ₹200 more than came in');
    expect(text).toContain('across 1 payment');
  });
});
