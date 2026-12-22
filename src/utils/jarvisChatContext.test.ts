import { describe, expect, it } from 'vitest';
import { Transaction } from '../types';
import { buildJarvisChatContext, chatKind } from './jarvisChatContext';

const tx = (over: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36).slice(2),
  amount: 100,
  type: 'debit',
  category: 'Food & Dining',
  merchant: 'Cafe',
  date: '2026-12-10',
  isManual: true,
  ...over,
});

describe('chatKind', () => {
  it('follows the app spending rules', () => {
    expect(chatKind({ type: 'debit' })).toBe('spending');
    expect(chatKind({ type: 'credit' })).toBe('income');
    expect(chatKind({ type: 'debit', isTransfer: true })).toBe('not counted');
    expect(chatKind({ type: 'credit', isTransfer: true })).toBe('not counted');
  });
});

describe('buildJarvisChatContext', () => {
  const now = new Date(2026, 11, 22, 12);

  it('labels a not-counted payment and leaves it out of the totals', () => {
    const ctx = buildJarvisChatContext(
      [
        tx({ amount: 250, merchant: 'Swiggy' }),
        tx({ amount: 40000, merchant: 'HDFC Credit Card Bill', category: 'Bills', isTransfer: true }),
        tx({ amount: 90000, type: 'credit', merchant: 'Salary', category: 'Income' }),
        tx({ amount: 5000, type: 'credit', merchant: 'Own savings', category: 'Transfer', isTransfer: true }),
      ],
      'INR',
      now
    );

    const bill = ctx.transactions.find(t => t.merchant === 'HDFC Credit Card Bill');
    expect(bill?.kind).toBe('not counted');
    expect(ctx.monthTotals).toEqual([
      { month: '2026-12', spending: 250, income: 90000, spendingByCategory: { 'Food & Dining': 250 } },
    ]);
  });

  it('gives today, the currency and newest-first rows on local days', () => {
    const ctx = buildJarvisChatContext(
      [tx({ date: '2026-11-30' }), tx({ date: '2026-12-01T00:00:00.000Z' })],
      'USD',
      now
    );
    expect(ctx.today).toBe('2026-12-22');
    expect(ctx.currency).toEqual({ code: 'USD', symbol: '$', name: 'US Dollar' });
    // A date the bank gave without a time keeps its day in every time zone.
    expect(ctx.transactions.map(t => t.date)).toEqual(['2026-12-01', '2026-11-30']);
    expect(ctx.monthTotals.map(m => m.month)).toEqual(['2026-12', '2026-11']);
  });

  it('sorts categories by spend, rounds to the paisa and skips bad dates', () => {
    const ctx = buildJarvisChatContext(
      [
        tx({ amount: 0.1, category: 'Shopping' }),
        tx({ amount: 0.2, category: 'Shopping' }),
        tx({ amount: 10, category: 'Travel' }),
        tx({ date: 'not a date', amount: 999 }),
      ],
      'INR',
      now
    );
    expect(ctx.transactions).toHaveLength(3);
    expect(ctx.monthTotals[0].spending).toBe(10.3);
    expect(Object.entries(ctx.monthTotals[0].spendingByCategory)).toEqual([
      ['Travel', 10],
      ['Shopping', 0.3],
    ]);
  });

  it('falls back to rupees for an unknown currency code', () => {
    const ctx = buildJarvisChatContext([], 'XYZ' as never, now);
    expect(ctx.currency.code).toBe('INR');
    expect(ctx.transactions).toEqual([]);
    expect(ctx.monthTotals).toEqual([]);
  });
});
