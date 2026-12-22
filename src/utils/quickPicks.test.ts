import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { quickPicks } from './quickPicks';

const tx = (over: Partial<Transaction> & { id: string }): Transaction => ({
  amount: 20,
  type: 'debit',
  category: 'Food & Dining',
  merchant: 'Chai',
  date: '2026-12-20T09:00:00.000Z',
  isManual: true,
  ...over,
});

const today = '2026-12-22';

describe('quickPicks', () => {
  it('ranks entries added by hand by how often they were added', () => {
    const picks = quickPicks(
      [
        tx({ id: '1', merchant: 'Auto', amount: 60, category: 'Transport', date: '2026-12-21T09:00:00.000Z' }),
        tx({ id: '2' }),
        tx({ id: '3', date: '2026-12-18T09:00:00.000Z' }),
        tx({ id: '4', date: '2026-12-15T09:00:00.000Z' }),
        tx({ id: '5', merchant: 'Auto', amount: 60, category: 'Transport', date: '2026-12-10T09:00:00.000Z' }),
      ],
      today
    );
    expect(picks.map((p) => [p.merchant, p.amount, p.count])).toEqual([
      ['Chai', 20, 3],
      ['Auto', 60, 2],
    ]);
    expect(picks[0].lastDay).toBe('2026-12-20');
  });

  it('puts the most recent first among equals', () => {
    const picks = quickPicks(
      [
        tx({ id: '1', merchant: 'Old', date: '2026-12-01T09:00:00.000Z' }),
        tx({ id: '2', merchant: 'New', date: '2026-12-21T09:00:00.000Z' }),
      ],
      today
    );
    expect(picks.map((p) => p.merchant)).toEqual(['New', 'Old']);
  });

  it('groups the same payee whatever the case and spacing, keeping the latest spelling and category', () => {
    const picks = quickPicks(
      [
        tx({ id: '1', merchant: 'chai  stall', category: 'Other', date: '2026-12-10T09:00:00.000Z' }),
        tx({ id: '2', merchant: 'Chai Stall', category: 'Food & Dining', date: '2026-12-20T09:00:00.000Z' }),
      ],
      today
    );
    expect(picks).toHaveLength(1);
    expect(picks[0]).toMatchObject({ merchant: 'Chai Stall', category: 'Food & Dining', count: 2 });
  });

  it('keeps a different amount, or income, as its own pick', () => {
    const picks = quickPicks(
      [
        tx({ id: '1', amount: 20 }),
        tx({ id: '2', amount: 25 }),
        tx({ id: '3', amount: 20, type: 'credit' }),
      ],
      today
    );
    expect(picks).toHaveLength(3);
  });

  it('leaves out SMS payments, pending ones, blank payees, zero amounts and old or future entries', () => {
    const picks = quickPicks(
      [
        tx({ id: '1', isManual: false }),
        tx({ id: '2', isPending: true }),
        tx({ id: '3', merchant: '   ' }),
        tx({ id: '4', amount: 0 }),
        tx({ id: '5', date: '2026-09-01T09:00:00.000Z' }),
        tx({ id: '6', date: '2026-12-30T09:00:00.000Z' }),
        tx({ id: '7', date: 'not a date' }),
      ],
      today
    );
    expect(picks).toEqual([]);
  });

  it('counts a day picked in Add Transaction (stored at UTC midnight) on that day', () => {
    const picks = quickPicks([tx({ id: '1', date: '2026-09-23T00:00:00.000Z' })], today);
    expect(picks).toHaveLength(1);
    expect(picks[0].lastDay).toBe('2026-09-23');
  });

  it('returns at most the limit', () => {
    const many = Array.from({ length: 10 }, (_, i) => tx({ id: String(i), merchant: `Shop ${i}` }));
    expect(quickPicks(many, today)).toHaveLength(6);
    expect(quickPicks(many, today, { limit: 2 })).toHaveLength(2);
  });
});
