import { describe, expect, it } from 'vitest';
import { TX_KIND_OPTIONS, matchesKindFilter } from './transactionKind';

const expense = { type: 'debit' as const };
const income = { type: 'credit' as const };
const cardBill = { type: 'debit' as const, isTransfer: true };
const ownTransferIn = { type: 'credit' as const, isTransfer: true };

describe('matchesKindFilter', () => {
  it('shows everything for All or an unknown value', () => {
    for (const tx of [expense, income, cardBill, ownTransferIn]) {
      expect(matchesKindFilter(tx, '')).toBe(true);
      expect(matchesKindFilter(tx, 'something-else')).toBe(true);
    }
  });

  it('shows only counted expenses for Spending', () => {
    expect(matchesKindFilter(expense, 'spending')).toBe(true);
    expect(matchesKindFilter(income, 'spending')).toBe(false);
    expect(matchesKindFilter(cardBill, 'spending')).toBe(false);
  });

  it('shows only counted money in for Income', () => {
    expect(matchesKindFilter(income, 'income')).toBe(true);
    expect(matchesKindFilter(expense, 'income')).toBe(false);
    expect(matchesKindFilter(ownTransferIn, 'income')).toBe(false);
  });

  it('shows only payments marked as not spending or income for Not counted', () => {
    expect(matchesKindFilter(cardBill, 'not-counted')).toBe(true);
    expect(matchesKindFilter(ownTransferIn, 'not-counted')).toBe(true);
    expect(matchesKindFilter(expense, 'not-counted')).toBe(false);
    expect(matchesKindFilter(income, 'not-counted')).toBe(false);
  });

  it('offers All first', () => {
    expect(TX_KIND_OPTIONS.map((o) => o.label)).toEqual(['All', 'Spending', 'Income', 'Not counted']);
  });
});
