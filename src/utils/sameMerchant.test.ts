import { describe, expect, it } from 'vitest';
import { Transaction } from '../types';
import { otherFromSameMerchant, sameMerchantPrompt } from './sameMerchant';

const tx = (id: string, merchant: string, category: string, extra: Partial<Transaction> = {}) =>
  ({
    id,
    merchant,
    category,
    amount: 100,
    type: 'debit',
    date: '2026-03-01T10:00:00.000Z',
    isManual: false,
    ...extra,
  }) as Transaction;

describe('otherFromSameMerchant', () => {
  const changed = tx('a', 'Swiggy', 'Food & Dining');

  it('finds the same merchant ignoring case and spacing, not yet in the category', () => {
    const list = [
      changed,
      tx('b', 'SWIGGY', 'Other'),
      tx('c', ' swiggy  ', 'Shopping'),
      tx('d', 'Swiggy', 'Food & Dining'),
      tx('e', 'Swiggy Instamart', 'Other'),
      tx('f', 'Zomato', 'Other'),
    ];
    expect(otherFromSameMerchant(list, changed, 'Food & Dining').map((t) => t.id)).toEqual([
      'b',
      'c',
    ]);
  });

  it('leaves transactions waiting for review alone', () => {
    const list = [changed, tx('b', 'Swiggy', 'Other', { isPending: true })];
    expect(otherFromSameMerchant(list, changed, 'Food & Dining')).toEqual([]);
  });

  it('never groups generic names like Unknown', () => {
    const unknown = tx('a', 'Unknown', 'Food & Dining');
    const list = [unknown, tx('b', 'Unknown', 'Other')];
    expect(otherFromSameMerchant(list, unknown, 'Food & Dining')).toEqual([]);
  });
});

describe('sameMerchantPrompt', () => {
  it('uses singular and plural', () => {
    expect(sameMerchantPrompt('Swiggy', 1, 'Food & Dining')).toBe(
      'Also move 1 other Swiggy transaction to Food & Dining? New ones from Swiggy will go there too.'
    );
    expect(sameMerchantPrompt('Swiggy', 3, 'Food & Dining')).toContain(
      '3 other Swiggy transactions'
    );
  });
});
