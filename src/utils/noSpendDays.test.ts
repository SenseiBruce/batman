import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { currentNoSpendStreak, firstTrackedDay, noSpendMonth, spendingDays } from './noSpendDays';

const tx = (id: string, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  amount: 100,
  type: 'debit',
  category: 'Food',
  merchant: id,
  date,
  isManual: true,
  ...extra,
});

describe('spendingDays', () => {
  it('counts only spending, not income or Not counted payments', () => {
    const days = spendingDays([
      tx('a', '2026-12-01T10:00:00'),
      tx('b', '2026-12-02T10:00:00', { type: 'credit' }),
      tx('c', '2026-12-03T10:00:00', { isTransfer: true }),
    ]);
    expect([...days]).toEqual(['2026-12-01']);
  });

  it('keeps a date stored without a time on its written day', () => {
    expect([...spendingDays([tx('a', '2026-12-05T00:00:00.000Z')])]).toEqual(['2026-12-05']);
  });
});

describe('firstTrackedDay', () => {
  it('is the earliest day of any transaction, income included', () => {
    expect(firstTrackedDay([tx('a', '2026-12-09T10:00:00'), tx('b', '2026-12-04T10:00:00', { type: 'credit' })])).toBe(
      '2026-12-04',
    );
    expect(firstTrackedDay([])).toBe('');
  });
});

describe('currentNoSpendStreak', () => {
  it('counts back from today while nothing was spent', () => {
    const txs = [tx('a', '2026-12-18T10:00:00')];
    expect(currentNoSpendStreak(txs, '2026-12-22')).toBe(4); // 19, 20, 21, 22
  });

  it('is zero once something is spent today', () => {
    expect(currentNoSpendStreak([tx('a', '2026-12-22T09:00:00')], '2026-12-22')).toBe(0);
  });

  it('runs back into the month before', () => {
    const txs = [tx('a', '2026-11-28T10:00:00')];
    expect(currentNoSpendStreak(txs, '2026-12-02')).toBe(4); // 29, 30, 1, 2
  });

  it('stops at the first tracked day and is zero with no data', () => {
    const txs = [tx('income', '2026-12-20T10:00:00', { type: 'credit' })];
    expect(currentNoSpendStreak(txs, '2026-12-22')).toBe(3); // 20, 21, 22
    expect(currentNoSpendStreak([], '2026-12-22')).toBe(0);
  });
});

describe('noSpendMonth', () => {
  const txs = [
    tx('a', '2026-12-01T10:00:00'),
    tx('b', '2026-12-02T10:00:00'),
    // 3, 4, 5 no spending
    tx('c', '2026-12-06T10:00:00'),
    tx('pay', '2026-12-07T10:00:00', { type: 'credit' }),
    // 7, 8 no spending
    tx('d', '2026-12-09T10:00:00'),
  ];

  it('counts no-spend days up to today and the best run', () => {
    const view = noSpendMonth(txs, '2026-12', '2026-12-10');
    expect(view.daysCounted).toBe(10);
    expect(view.noSpendDays).toBe(6); // 3, 4, 5, 7, 8, 10
    expect(view.bestStreak).toBe(3);
    expect(view.currentStreak).toBe(1);
    expect(view.days).toHaveLength(31);
    expect(view.days[9]).toEqual({ day: '2026-12-10', state: 'today' });
    expect(view.days[10].state).toBe('untracked');
    expect(view.days[0].state).toBe('spent');
    expect(view.days[2].state).toBe('no-spend');
  });

  it('leaves out days before the first transaction', () => {
    const view = noSpendMonth([tx('a', '2026-12-15T10:00:00')], '2026-12', '2026-12-17');
    expect(view.days[13].state).toBe('untracked');
    expect(view.daysCounted).toBe(3);
    expect(view.noSpendDays).toBe(2);
  });

  it('has no current streak for a past month and counts all its days', () => {
    const view = noSpendMonth(txs, '2026-12', '2027-01-05');
    expect(view.currentStreak).toBeNull();
    expect(view.daysCounted).toBe(31);
    expect(view.noSpendDays).toBe(31 - 4);
    expect(view.bestStreak).toBe(22); // 10 to 31
  });

  it('counts nothing for a month still to come or before tracking', () => {
    expect(noSpendMonth(txs, '2027-02', '2026-12-10').daysCounted).toBe(0);
    expect(noSpendMonth(txs, '2026-11', '2026-12-10').daysCounted).toBe(0);
  });

  it('knows February has 28 days', () => {
    expect(noSpendMonth([], '2027-02', '2027-03-01').days).toHaveLength(28);
  });
});
