import { describe, expect, it } from 'vitest';
import type { Subscription } from '../services/subscriptionService';
import { dueLabel, upcomingBills, upcomingBillsTotal } from './upcomingBills';

// Made-up subscriptions.
const sub = (id: string, nextDueDate: string, over: Partial<Subscription> = {}): Subscription => ({
  id,
  merchant: id,
  amount: 199,
  lastPaymentDate: '2026-11-01',
  nextDueDate,
  frequencyDays: 30,
  ...over,
});

const today = '2026-12-22';

describe('upcomingBills', () => {
  it('lists bills due from today to six days on, soonest first', () => {
    const bills = upcomingBills(
      [
        sub('Gym', '2026-12-28'),
        sub('Music', '2026-12-22'),
        sub('Phone', '2026-12-29'),
        sub('Video', '2026-12-23', { amount: 649 }),
      ],
      today
    );
    expect(bills.map((b) => [b.merchant, b.dueDay, b.daysAway])).toEqual([
      ['Music', '2026-12-22', 0],
      ['Video', '2026-12-23', 1],
      ['Gym', '2026-12-28', 6],
    ]);
  });

  it('moves a passed due date on to its next one', () => {
    // Monthly plan last due on 25 November: next due 25 December.
    const [bill] = upcomingBills([sub('Cloud', '2026-11-25')], today);
    expect(bill).toMatchObject({ dueDay: '2026-12-25', daysAway: 3 });
  });

  it('reads a due date stored with a time', () => {
    const [bill] = upcomingBills([sub('News', '2026-12-24T00:00:00.000Z')], today);
    expect(bill.dueDay).toBe('2026-12-24');
  });

  it('leaves out plans with no amount or an unreadable date', () => {
    expect(
      upcomingBills([sub('Free', '2026-12-23', { amount: 0 }), sub('Odd', 'soon')], today)
    ).toEqual([]);
  });

  it('crosses into the new year', () => {
    const bills = upcomingBills([sub('Domain', '2027-01-02', { frequencyDays: 365 })], '2026-12-30');
    expect(bills[0]).toMatchObject({ dueDay: '2027-01-02', daysAway: 3 });
  });

  it('returns nothing for a bad today or window', () => {
    expect(upcomingBills([sub('Gym', '2026-12-23')], 'not a day')).toEqual([]);
    expect(upcomingBills([sub('Gym', '2026-12-23')], today, 0)).toEqual([]);
  });
});

describe('upcomingBillsTotal', () => {
  it('adds the amounts to the paisa', () => {
    const bills = upcomingBills(
      [sub('A', '2026-12-23', { amount: 0.1 }), sub('B', '2026-12-24', { amount: 0.2 })],
      today
    );
    expect(upcomingBillsTotal(bills)).toBe(0.3);
    expect(upcomingBillsTotal([])).toBe(0);
  });
});

describe('dueLabel', () => {
  it('says today, tomorrow or how many days', () => {
    expect(dueLabel(0)).toBe('Today');
    expect(dueLabel(1)).toBe('Tomorrow');
    expect(dueLabel(4)).toBe('In 4 days');
  });
});
