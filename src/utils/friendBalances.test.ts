import { describe, expect, it } from 'vitest';
import type { Friend, SplitExpense } from '../types';
import { computeFriendBalances } from './friendBalances';

// Made-up people and amounts.
const friend = (id: string, name: string): Friend => ({
  id,
  name,
  totalOwed: 0,
  totalOwing: 0,
  addedDate: '2026-08-01',
});
const split = (
  id: string,
  paidBy: string,
  participants: { id: string; name: string; amount: number; paid: boolean }[]
): SplitExpense => ({
  id,
  transactionId: `t-${id}`,
  totalAmount: participants.reduce((sum, p) => sum + p.amount, 0),
  paidBy,
  splitType: 'custom',
  createdDate: '2026-08-01',
  isSettled: false,
  participants,
});

describe('computeFriendBalances', () => {
  it('adds up a friend across splits even though each split gives them a new id', () => {
    const [asha] = computeFriendBalances(
      [
        split('s1', 'me', [{ id: 'a1', name: 'Asha Rao', amount: 450, paid: false }]),
        split('s2', 'me', [{ id: 'a2', name: 'asha rao ', amount: 300, paid: false }]),
        split('s3', 'me', [{ id: 'a3', name: 'Asha Rao', amount: 100, paid: true }]),
      ],
      [friend('a1', 'Asha Rao')]
    );
    expect(asha.totalOwed).toBe(750);
    expect(asha.totalOwing).toBe(0);
  });

  it('counts what I owe when someone else paid, and clears settled friends', () => {
    const [dev, mira] = computeFriendBalances(
      [split('s1', 'd1', [{ id: 'd1', name: 'Dev', amount: 200, paid: false }])],
      [friend('d1', 'Dev'), { ...friend('m1', 'Mira'), totalOwed: 500 }]
    );
    expect(dev.totalOwing).toBe(200);
    expect(mira.totalOwed).toBe(0);
  });
});
