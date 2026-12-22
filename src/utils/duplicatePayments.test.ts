import { beforeEach, describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import {
  dismissDuplicateGroup,
  duplicateGroupKey,
  findDuplicateGroups,
  loadDismissedDuplicates,
  looksLikeDuplicate,
  looksLikeSameMerchant,
} from './duplicatePayments';

const tx = (id: string, merchant: string, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  amount: 250,
  type: 'debit',
  category: 'Food',
  merchant,
  date,
  isManual: false,
  ...extra,
});

describe('looksLikeSameMerchant', () => {
  it.each([
    ['Swiggy', 'SWIGGY'],
    ['Swiggy', 'UPI-SWIGGY-BLR'],
    ['Amazon', 'AMAZON PAY INDIA'],
    ['Big Bazaar', 'bigbazaar'],
    ['Zomato Ltd', 'zomato'],
  ])('%s and %s match', (a, b) => {
    expect(looksLikeSameMerchant(a, b)).toBe(true);
  });

  it.each([
    ['Swiggy', 'Zomato'],
    ['UPI', 'UPI'],
    ['Unknown', 'Unknown'],
    ['Uber', 'Ola Cabs'],
    ['ABC', 'ABCD Store'],
  ])('%s and %s do not match', (a, b) => {
    expect(looksLikeSameMerchant(a, b)).toBe(false);
  });
});

describe('looksLikeDuplicate', () => {
  const sms = tx('sms', 'UPI-SWIGGY', '2026-12-22T13:05:00Z', { rawSms: 'Rs 250 debited to SWIGGY' });

  it('matches a hand-added copy of an SMS payment on the same day', () => {
    expect(looksLikeDuplicate(sms, tx('hand', 'Swiggy', '2026-12-22T08:00:00Z', { isManual: true }))).toBe(true);
  });

  it('needs the same amount and type', () => {
    expect(looksLikeDuplicate(sms, tx('x', 'Swiggy', '2026-12-22T13:00:00Z', { amount: 251 }))).toBe(false);
    expect(looksLikeDuplicate(sms, tx('x', 'Swiggy', '2026-12-22T13:00:00Z', { type: 'credit' }))).toBe(false);
    expect(looksLikeDuplicate(sms, tx('x', 'Swiggy', '2026-12-22T13:00:00Z', { amount: 250.001 }))).toBe(true);
  });

  it('does not match the same payee on another day', () => {
    expect(looksLikeDuplicate(sms, tx('x', 'Swiggy', '2026-12-19T13:00:00Z'))).toBe(false);
  });

  it('matches the same SMS text whatever the names', () => {
    expect(looksLikeDuplicate(sms, tx('x', 'Other', '2026-12-01T13:00:00Z', { rawSms: ' Rs 250 debited to SWIGGY ' }))).toBe(
      true,
    );
  });

  it('matches nameless payments only minutes apart', () => {
    const a = tx('a', 'UPI', '2026-12-22T10:00:00Z');
    expect(looksLikeDuplicate(a, tx('b', 'Unknown', '2026-12-22T10:05:00Z'))).toBe(true);
    expect(looksLikeDuplicate(a, tx('b', 'Unknown', '2026-12-22T10:30:00Z'))).toBe(false);
  });

  it('never matches a transaction with itself or a bad date', () => {
    expect(looksLikeDuplicate(sms, sms)).toBe(false);
    expect(looksLikeDuplicate(sms, tx('x', 'Swiggy', 'not a date'))).toBe(false);
  });
});

describe('findDuplicateGroups', () => {
  const txs = [
    tx('a1', 'Swiggy', '2026-12-22T08:00:00Z', { isManual: true }),
    tx('a2', 'UPI-SWIGGY', '2026-12-22T08:30:00Z'),
    tx('a3', 'SWIGGY', '2026-12-22T09:00:00Z'),
    tx('b1', 'Uber', '2026-12-20T08:00:00Z', { amount: 180 }),
    tx('b2', 'UBER INDIA', '2026-12-20T08:01:00Z', { amount: 180 }),
    tx('c1', 'Zomato', '2026-12-21T08:00:00Z'),
    tx('p1', 'Uber', '2026-12-20T08:02:00Z', { amount: 180, isPending: true }),
  ];

  it('groups copies of one payment, newest group first', () => {
    const groups = findDuplicateGroups(txs);
    expect(groups.map((g) => g.transactions.map((t) => t.id))).toEqual([
      ['a1', 'a2', 'a3'],
      ['b1', 'b2'],
    ]);
    expect(groups[1].key).toBe('b1|b2');
  });

  it('leaves out groups said to be separate payments', () => {
    const groups = findDuplicateGroups(txs, new Set(['a1|a2|a3']));
    expect(groups.map((g) => g.key)).toEqual(['b1|b2']);
  });

  it('finds nothing in a clean list', () => {
    expect(findDuplicateGroups([txs[0], txs[3], txs[5]])).toEqual([]);
  });
});

describe('dismissed groups', () => {
  beforeEach(() => localStorage.clear());

  it('are remembered', () => {
    expect(loadDismissedDuplicates().size).toBe(0);
    dismissDuplicateGroup(duplicateGroupKey([{ id: 'b' }, { id: 'a' }]));
    expect([...loadDismissedDuplicates()]).toEqual(['a|b']);
  });

  it('survive bad stored data', () => {
    localStorage.setItem('jarvis_not_duplicates', '{oops');
    expect(loadDismissedDuplicates().size).toBe(0);
    localStorage.setItem('jarvis_not_duplicates', JSON.stringify(['x', 3]));
    expect([...loadDismissedDuplicates()]).toEqual(['x']);
  });
});
