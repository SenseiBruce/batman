import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import {
  cadenceFor,
  detectSubscriptions,
  mergeDetectedSubscriptions,
  rollDueDatesForward,
  upcomingDueDate,
  type Subscription,
} from './subscriptionService';

// All merchants and amounts here are invented.
let seq = 0;
const pay = (merchant: string, amount: number, date: string, extra: Partial<Transaction> = {}) =>
  ({
    id: `t${seq++}`,
    merchant,
    amount,
    date: `${date}T09:00:00.000Z`,
    type: 'debit',
    category: 'Subscriptions',
    isManual: false,
    ...extra,
  }) as Transaction;

const NOW = new Date('2026-06-10T00:00:00.000Z');
const detect = (txs: Transaction[]) => detectSubscriptions(txs, 30, 0.1, NOW);

describe('detectSubscriptions', () => {
  it('finds a monthly plan and predicts the next charge', () => {
    const subs = detect([
      pay('Streamly', 199, '2026-03-05'),
      pay('Streamly', 199, '2026-04-05'),
      pay('Streamly', 199, '2026-05-05'),
      pay('Streamly', 199, '2026-06-05'),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({
      id: 'sub-streamly-monthly',
      merchant: 'Streamly',
      amount: 199,
      lastPaymentDate: '2026-06-05',
      nextDueDate: '2026-07-05',
      frequencyDays: 31,
    });
  });

  it('finds weekly, quarterly and yearly plans', () => {
    const subs = detect([
      pay('Daily Paper', 40, '2026-05-20'),
      pay('Daily Paper', 40, '2026-05-27'),
      pay('Daily Paper', 40, '2026-06-03'),
      pay('CloudNote', 899, '2025-12-01'),
      pay('CloudNote', 899, '2026-03-02'),
      pay('GymPass', 4999, '2025-06-01'),
      pay('GymPass', 4999, '2026-06-01'),
    ]);
    const byMerchant = Object.fromEntries(
      subs.map((s) => [s.merchant, cadenceFor(s.frequencyDays)?.name])
    );
    expect(byMerchant).toEqual({
      'Daily Paper': 'weekly',
      CloudNote: 'quarterly',
      GymPass: 'yearly',
    });
  });

  it('still finds a plan among one-off purchases at the same merchant', () => {
    const subs = detect([
      pay('ShopKart', 179, '2026-03-12'),
      pay('ShopKart', 2350, '2026-03-20'),
      pay('ShopKart', 179, '2026-04-12'),
      pay('ShopKart', 640, '2026-04-30'),
      pay('ShopKart', 179, '2026-05-12'),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ amount: 179, lastPaymentDate: '2026-05-12' });
  });

  it('keeps a plan through a price rise and uses the new price', () => {
    const subs = detect([
      pay('Streamly', 199, '2026-02-05'),
      pay('Streamly', 199, '2026-03-05'),
      pay('Streamly', 249, '2026-04-05'),
      pay('Streamly', 249, '2026-05-05'),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].amount).toBe(249);
  });

  it('ignores payments with uneven gaps, even if they average a month', () => {
    const subs = detect([
      pay('Corner Cafe', 120, '2026-03-01'),
      pay('Corner Cafe', 120, '2026-03-11'),
      pay('Corner Cafe', 120, '2026-04-30'),
    ]);
    expect(subs).toEqual([]);
  });

  it('leaves out a plan that stopped more than two cycles ago', () => {
    const subs = detect([
      pay('OldMusic', 99, '2026-01-02'),
      pay('OldMusic', 99, '2026-02-02'),
      pay('OldMusic', 99, '2026-03-02'),
    ]);
    expect(subs).toEqual([]);
  });

  it('gives merchants whose names share a slug different ids', () => {
    const dates = ['2026-03-05', '2026-04-05', '2026-05-05'];
    const subs = detect([
      ...dates.map((d) => pay('A&B', 99, d)),
      ...dates.map((d) => pay('A B', 149, d)),
    ]);
    expect(subs.map((s) => s.id).sort()).toEqual(['sub-a-b-monthly', 'sub-a-b-monthly-2']);
  });

  it('skips credits, manual entries, transfers, pending items and unknown payees', () => {
    const dates = ['2026-03-05', '2026-04-05', '2026-05-05'];
    const subs = detect([
      ...dates.map((d) => pay('Refunder', 50, d, { type: 'credit' })),
      ...dates.map((d) => pay('Typed In', 50, d, { isManual: true })),
      ...dates.map((d) => pay('Savings', 5000, d, { isTransfer: true })),
      ...dates.map((d) => pay('Waiting', 75, d, { isPending: true })),
      ...dates.map((d) => pay('Unknown', 300, d)),
    ]);
    expect(subs).toEqual([]);
  });
});

describe('next due date', () => {
  it('renews month-based plans on the same day, clamped to short months', () => {
    const subs = detect([
      pay('EndOfMonth', 99, '2026-03-31'),
      pay('EndOfMonth', 99, '2026-04-30'),
      pay('EndOfMonth', 99, '2026-05-31'),
    ]);
    expect(subs[0].nextDueDate).toBe('2026-06-30');
  });

  it('adds the gap in days for weekly plans', () => {
    const subs = detect([
      pay('Daily Paper', 40, '2026-05-20'),
      pay('Daily Paper', 40, '2026-05-27'),
      pay('Daily Paper', 40, '2026-06-03'),
    ]);
    expect(subs[0].nextDueDate).toBe('2026-06-10');
  });
});

describe('local calendar days', () => {
  // 00:30 local time, whatever zone the tests run in. In India this is 19:00 UTC the
  // day before, which used to put the payment and the next due date a day early.
  const justAfterMidnight = (month: number, day: number) =>
    new Date(2026, month - 1, day, 0, 30).toISOString();

  it('keeps a payment made just after midnight on its own day', () => {
    const subs = detect(
      [3, 4, 5].map((month) => pay('NightPlan', 149, '', { date: justAfterMidnight(month, 5) }))
    );
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ lastPaymentDate: '2026-05-05', nextDueDate: '2026-06-05' });
  });

  it('keeps a weekly plan paid late at night on its weekday', () => {
    const subs = detect([
      pay('NightPaper', 40, '', { date: justAfterMidnight(5, 20) }),
      pay('NightPaper', 40, '', { date: justAfterMidnight(5, 27) }),
      pay('NightPaper', 40, '', { date: justAfterMidnight(6, 3) }),
    ]);
    expect(subs[0]).toMatchObject({ lastPaymentDate: '2026-06-03', nextDueDate: '2026-06-10' });
  });
});

describe('upcomingDueDate', () => {
  const plan = (nextDueDate: string, frequencyDays: number) => ({ nextDueDate, frequencyDays });

  it('leaves a due date of today or later alone', () => {
    expect(upcomingDueDate(plan('2026-06-10', 30), '2026-06-10')).toBe('2026-06-10');
    expect(upcomingDueDate(plan('2026-07-01', 30), '2026-06-10')).toBe('2026-07-01');
  });

  it('moves a passed monthly date to the same day of a later month', () => {
    expect(upcomingDueDate(plan('2026-05-05', 31), '2026-06-10')).toBe('2026-07-05');
    expect(upcomingDueDate(plan('2026-06-05', 30), '2026-06-06')).toBe('2026-07-05');
    expect(upcomingDueDate(plan('2025-11-20', 30), '2026-02-03')).toBe('2026-02-20');
  });

  it('keeps the 31st as the plan day after clamping in short months', () => {
    expect(upcomingDueDate(plan('2026-01-31', 30), '2026-02-15')).toBe('2026-02-28');
    expect(upcomingDueDate(plan('2026-01-31', 30), '2026-03-05')).toBe('2026-03-31');
  });

  it('moves quarterly and yearly plans by whole cycles', () => {
    expect(upcomingDueDate(plan('2026-01-15', 91), '2026-06-10')).toBe('2026-07-15');
    expect(upcomingDueDate(plan('2025-03-01', 365), '2026-06-10')).toBe('2027-03-01');
  });

  it('adds whole periods of days for other plans', () => {
    expect(upcomingDueDate(plan('2026-06-03', 7), '2026-06-10')).toBe('2026-06-10');
    expect(upcomingDueDate(plan('2026-06-03', 7), '2026-06-11')).toBe('2026-06-17');
    expect(upcomingDueDate(plan('2026-05-01', 14), '2026-06-10')).toBe('2026-06-12');
  });

  it('leaves unreadable dates and plans with no frequency alone', () => {
    expect(upcomingDueDate(plan('soon', 30), '2026-06-10')).toBe('soon');
    expect(upcomingDueDate(plan('2026-05-01', 0), '2026-06-10')).toBe('2026-05-01');
  });
});

describe('rollDueDatesForward', () => {
  it('updates only the subscriptions whose due date has passed', () => {
    const current: Subscription = {
      id: 'a',
      merchant: 'Streamly',
      amount: 199,
      lastPaymentDate: '2026-06-05',
      nextDueDate: '2026-07-05',
      frequencyDays: 30,
    };
    const passed: Subscription = { ...current, id: 'b', nextDueDate: '2026-05-20' };
    const rolled = rollDueDatesForward([current, passed], '2026-06-10');
    expect(rolled[0]).toBe(current);
    expect(rolled[1]).toEqual({ ...passed, nextDueDate: '2026-06-20' });
  });
});

describe('mergeDetectedSubscriptions', () => {
  const stored = (over: Partial<Subscription>): Subscription => ({
    id: 'x',
    merchant: 'Streamly',
    amount: 199,
    lastPaymentDate: '2026-04-05',
    nextDueDate: '2026-05-05',
    frequencyDays: 30,
    ...over,
  });

  it('keeps subscriptions the user added that detection does not see', () => {
    const manual = stored({ id: '1700000000000', merchant: 'Landlord Wifi' });
    expect(mergeDetectedSubscriptions([manual], [])).toEqual([manual]);
  });

  it('updates a matching subscription when a newer payment arrives, keeping the user name', () => {
    const mine = stored({ id: 'mine', merchant: 'streamly ', frequencyDays: 31 });
    const found = stored({
      id: 'sub-streamly-monthly',
      amount: 249,
      lastPaymentDate: '2026-05-05',
      nextDueDate: '2026-06-05',
    });
    expect(mergeDetectedSubscriptions([mine], [found])).toEqual([
      { ...mine, amount: 249, lastPaymentDate: '2026-05-05', nextDueDate: '2026-06-05' },
    ]);
  });

  it('does not overwrite a user edit with an older detection', () => {
    const mine = stored({ id: 'mine', amount: 220, lastPaymentDate: '2026-05-05' });
    const found = stored({ id: 'sub-streamly-monthly', lastPaymentDate: '2026-04-05' });
    expect(mergeDetectedSubscriptions([mine], [found])).toEqual([mine]);
  });

  it('adds new finds without clashing ids', () => {
    const mine = stored({ id: 'sub-gympass-yearly', merchant: 'Streamly' });
    const found = stored({ id: 'sub-gympass-yearly', merchant: 'GymPass', frequencyDays: 365 });
    const merged = mergeDetectedSubscriptions([mine], [found]);
    expect(merged.map((s) => s.id)).toEqual(['sub-gympass-yearly', 'sub-gympass-yearly-new']);
  });

  it('treats the same merchant on another cadence as a separate plan', () => {
    const monthly = stored({ id: 'm', merchant: 'ShopKart', frequencyDays: 30 });
    const yearly = stored({ id: 'sub-shopkart-yearly', merchant: 'ShopKart', frequencyDays: 365 });
    expect(mergeDetectedSubscriptions([monthly], [yearly])).toHaveLength(2);
  });
});
