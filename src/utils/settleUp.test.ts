import { describe, expect, it } from 'vitest';
import type { SplitExpense } from '../types';
import { formatSettleUpSummary, settleUpLines, settleUpWith } from './settleUp';

// Made-up people and amounts.
const split = (id: string, paidBy: string, participants: Array<[string, number, boolean?]>): SplitExpense => ({
  id,
  transactionId: `t-${id}`,
  totalAmount: participants.reduce((s, [, a]) => s + a, 0),
  paidBy,
  splitType: 'equal',
  createdDate: '2026-12-01',
  isSettled: false,
  participants: participants.map(([name, amount, paid], i) => ({
    id: `${id}-p${i}`,
    name,
    amount,
    paid: paid ?? false,
  })),
});
const fmt = (n: number) => `₹${n}`;

const splits = [
  split('dinner', 'me', [['Asha Rao', 450], ['Dev', 450, true]]),
  split('cab', 'me', [[' asha rao ', 300.5], ['Mira', 120]]),
  split('tickets', 'p-mira', [['Mira', 500]]),
  split('snacks', 'me', [['Kabir', 0]]),
];

describe('settleUpLines', () => {
  it('adds up each person across splits and nets what you owe each other', () => {
    expect(settleUpLines(splits)).toEqual([
      { name: 'Asha Rao', theyOwe: 750.5, youOwe: 0, net: 750.5, shares: 2 },
      { name: 'Mira', theyOwe: 120, youOwe: 500, net: -380, shares: 2 },
    ]);
  });

  it('is empty when everything is paid', () => {
    expect(settleUpLines([split('x', 'me', [['Dev', 100, true]])])).toEqual([]);
  });
});

describe('settleUpWith', () => {
  const when = new Date('2026-12-16T10:00:00.000Z');

  it('marks every unpaid share of that person paid and settles finished splits', () => {
    const changed = settleUpWith(splits, 'ASHA RAO', when);
    expect(changed.map((s) => s.id)).toEqual(['dinner', 'cab']);
    const [dinner, cab] = changed;
    expect(dinner.isSettled).toBe(true);
    expect(dinner.settledDate).toBe(when.toISOString());
    expect(dinner.participants[0]).toMatchObject({ paid: true, paidDate: when.toISOString() });
    // Mira still owes her part of the cab.
    expect(cab.isSettled).toBe(false);
    expect(cab.settledDate).toBeUndefined();
    expect(cab.participants.map((p) => p.paid)).toEqual([true, false]);
  });

  it('leaves splits without that person alone and does not change the input', () => {
    expect(settleUpWith(splits, 'Nobody', when)).toEqual([]);
    expect(splits[0].participants[0].paid).toBe(false);
  });
});

describe('formatSettleUpSummary', () => {
  it('says who pays whom and the overall result', () => {
    expect(formatSettleUpSummary(settleUpLines(splits), fmt)).toBe(
      ['Settle-up', '- Asha Rao pays me ₹750.5', '- I pay Mira ₹380', 'Overall I get back ₹370.5.'].join('\n'),
    );
  });

  it('says when everyone is square', () => {
    expect(formatSettleUpSummary([], fmt)).toBe('Settle-up: everyone is square.');
    expect(
      formatSettleUpSummary(
        settleUpLines([split('a', 'me', [['Ravi', 100]]), split('b', 'p-ravi', [['Ravi', 100]])]),
        fmt,
      ),
    ).toBe('Settle-up: everyone is square.');
  });

  it('says what you pay overall', () => {
    expect(formatSettleUpSummary(settleUpLines([split('b', 'p-ravi', [['Ravi', 90]])]), fmt)).toBe(
      'Settle-up\n- I pay Ravi ₹90\nOverall I pay ₹90.',
    );
  });
});
