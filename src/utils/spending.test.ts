import { describe, expect, it } from 'vitest';
import { isIncome, isNotCounted, isSpending } from './spending';

describe('spending helpers', () => {
  it('counts ordinary expenses and income', () => {
    expect(isSpending({ type: 'debit' })).toBe(true);
    expect(isIncome({ type: 'credit' })).toBe(true);
    expect(isSpending({ type: 'credit' })).toBe(false);
    expect(isIncome({ type: 'debit' })).toBe(false);
    expect(isNotCounted({})).toBe(false);
  });

  it('leaves out transactions marked as not spending or income', () => {
    expect(isNotCounted({ isTransfer: true })).toBe(true);
    expect(isSpending({ type: 'debit', isTransfer: true })).toBe(false);
    expect(isIncome({ type: 'credit', isTransfer: true })).toBe(false);
    expect(isSpending({ type: 'debit', isTransfer: false })).toBe(true);
  });
});
