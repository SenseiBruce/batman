import { describe, expect, it } from 'vitest';
import { Transaction } from '../types';
import { monthCashFlow } from './cashFlow';

const tx = (over: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2),
  amount: 100,
  type: 'debit',
  category: 'Food & Dining',
  merchant: 'Cafe',
  date: '2026-12-10T12:00:00',
  isManual: true,
  ...over,
});

describe('monthCashFlow', () => {
  it('adds up income and spending for the month and works out what was saved', () => {
    const { current, hasData } = monthCashFlow(
      [
        tx({ type: 'credit', amount: 80000, category: 'Income', merchant: 'Salary' }),
        tx({ amount: 20000.25 }),
        tx({ amount: 9999.75 }),
      ],
      '2026-12'
    );
    expect(hasData).toBe(true);
    expect(current).toEqual({ month: '2026-12', income: 80000, spending: 30000, net: 50000, savingsRate: 63 });
  });

  it('counts a payment marked not spending or income as neither', () => {
    const { current } = monthCashFlow(
      [
        tx({ amount: 500 }),
        tx({ amount: 40000, isTransfer: true, merchant: 'Card bill' }),
        tx({ type: 'credit', amount: 15000, isTransfer: true, merchant: 'From savings' }),
      ],
      '2026-12'
    );
    expect(current.spending).toBe(500);
    expect(current.income).toBe(0);
    expect(current.net).toBe(-500);
    expect(current.savingsRate).toBeNull();
  });

  it('gives the month before for comparison, across a year end', () => {
    const { current, previous } = monthCashFlow(
      [
        tx({ date: '2026-12-31T23:30:00', amount: 300 }),
        tx({ date: '2027-01-02T09:00:00', type: 'credit', amount: 1000 }),
        // A date the bank gave without a time stays on its day in every time zone.
        tx({ date: '2027-01-01T00:00:00.000Z', amount: 200 }),
      ],
      '2027-01'
    );
    expect(current).toMatchObject({ month: '2027-01', income: 1000, spending: 200, net: 800, savingsRate: 80 });
    expect(previous).toMatchObject({ month: '2026-12', income: 0, spending: 300, net: -300 });
  });

  it('has no data when neither month has counted transactions', () => {
    expect(monthCashFlow([tx({ date: '2026-10-01T12:00:00' })], '2026-12').hasData).toBe(false);
    expect(monthCashFlow([tx({ isTransfer: true })], '2026-12').hasData).toBe(false);
  });
});
