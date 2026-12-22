import { describe, expect, it } from 'vitest';
import type { Category, Transaction } from '../types';
import { applyRollovers } from './budgetRollover';

const debit = (id: string, amount: number, date: string, category: string): Transaction => ({
  id,
  amount,
  type: 'debit',
  category,
  merchant: id,
  date,
  isManual: true,
});

const make = (
  id: string,
  period: 'weekly' | 'monthly' | 'yearly',
  budget: number,
  rollover = true
): Category => ({
  id,
  name: id,
  color: '#fff',
  icon: '•',
  budget,
  budgetConfig: { period, rollover, alerts: { enabled: true, threshold: 80 } },
});

// Tuesday 22 Dec 2026; last week ran 14-20 Dec, last month was November.
const today = '2026-12-22';
const txs = [
  debit('w-last-week', 300, '2026-12-16T12:00:00', 'coffee'),
  debit('w-this-week', 50, '2026-12-21T12:00:00', 'coffee'),
  debit('m-nov', 4000, '2026-11-10T12:00:00', 'food'),
  debit('m-dec', 999, '2026-12-02T12:00:00', 'food'),
];

describe('applyRollovers', () => {
  it("carries last week's leftover into a weekly budget when a new week starts", () => {
    const res = applyRollovers(
      [make('coffee', 'weekly', 500)],
      txs,
      { weekly: '2026-12-14', monthly: '2026-12', yearly: '2026' },
      today
    );
    expect(res.changed).toBe(true);
    expect(res.categories[0].rolloverAmount).toBe(200);
    expect(res.marks).toEqual({ weekly: '2026-12-21', monthly: '2026-12', yearly: '2026' });
  });

  it('does nothing again in the same week', () => {
    const cats = [make('coffee', 'weekly', 500)];
    const marks = { weekly: '2026-12-21', monthly: '2026-12', yearly: '2026' };
    const res = applyRollovers(cats, txs, marks, today);
    expect(res.changed).toBe(false);
    expect(res.categories).toBe(cats);
  });

  it('keeps monthly rollover on month changes only, as before', () => {
    const cats = [make('food', 'monthly', 5000), make('coffee', 'weekly', 500)];
    // Old saves only knew the month: this month is already done.
    const sameMonth = applyRollovers(cats, txs, { monthly: '2026-12' }, today);
    expect(sameMonth.categories[0].rolloverAmount).toBeUndefined();
    expect(sameMonth.categories[1].rolloverAmount).toBe(200);

    const newMonth = applyRollovers(cats, txs, { monthly: '2026-11', weekly: '2026-12-21' }, today);
    expect(newMonth.categories[0].rolloverAmount).toBe(1000);
    expect(newMonth.categories[1].rolloverAmount).toBeUndefined();
  });

  it('leaves categories without rollover alone', () => {
    const res = applyRollovers([make('coffee', 'weekly', 500, false)], txs, {}, today);
    expect(res.changed).toBe(false);
    expect(res.marks.weekly).toBe('2026-12-21');
  });
});
