import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { findPayday, nextMonthlyDay, paydayCountdown, paydayDate } from './payday';

const credit = (id: string, amount: number, date: string, merchant = 'ACME Payroll'): Transaction => ({
  id,
  amount,
  type: 'credit',
  category: 'Income',
  merchant,
  date,
  isManual: false,
});
const debit = (id: string, amount: number, date: string): Transaction => ({
  id,
  amount,
  type: 'debit',
  category: 'Food',
  merchant: id,
  date,
  isManual: true,
});

const today = '2026-12-22';
const salary = [
  credit('s1', 80000, '2026-09-01T10:00:00'),
  credit('s2', 80000, '2026-10-01T10:00:00'),
  credit('s3', 85000, '2026-11-01T10:00:00'),
  credit('s4', 85000, '2026-12-01T10:00:00', 'ACME PAYROLL'),
];

describe('nextMonthlyDay', () => {
  it('keeps the day of the month', () => {
    expect(nextMonthlyDay('2026-12-01')).toBe('2027-01-01');
    expect(nextMonthlyDay('2026-01-15')).toBe('2026-02-15');
  });
  it('keeps a month-end pay at the month end', () => {
    expect(nextMonthlyDay('2026-10-31')).toBe('2026-11-30');
    expect(nextMonthlyDay('2026-11-30')).toBe('2026-12-31');
    expect(nextMonthlyDay('2026-01-31')).toBe('2026-02-28');
    expect(nextMonthlyDay('2028-01-30')).toBe('2028-02-29');
  });
});

describe('findPayday', () => {
  it('finds a monthly salary and when the next one is due', () => {
    const p = findPayday(
      [
        ...salary,
        debit('rent', 20000, '2026-12-02T10:00:00'),
        debit('food', 3000, '2026-12-20T10:00:00'),
        debit('before', 999, '2026-11-30T10:00:00'),
        credit('refund', 500, '2026-12-10T10:00:00', 'Amazon refund'),
        { ...debit('card bill', 15000, '2026-12-05T10:00:00'), isTransfer: true },
      ],
      today
    )!;
    expect(p).toMatchObject({
      source: 'ACME PAYROLL',
      usualAmount: 82500,
      lastDay: '2026-12-01',
      nextDay: '2027-01-01',
      daysLeft: 10,
      cycleDays: 31,
      spentSince: 23000,
      inSince: 85500,
    });
  });

  it('says how late a pay is once its day has passed', () => {
    const p = findPayday(salary, '2027-01-03')!;
    expect(p.nextDay).toBe('2027-01-01');
    expect(p.daysLeft).toBe(-2);
  });

  it('adds up two credits from the payer on the same day', () => {
    const p = findPayday(
      [...salary.slice(0, 3), credit('a', 60000, '2026-12-01T09:00:00'), credit('b', 25000, '2026-12-01T09:05:00')],
      today
    )!;
    expect(p.usualAmount).toBe(82500);
  });

  it('needs two pays about a month apart', () => {
    expect(findPayday([salary[3]], today)).toBeNull();
    expect(
      findPayday([credit('a', 1000, '2026-12-01T10:00:00'), credit('b', 1000, '2026-12-08T10:00:00')], today)
    ).toBeNull();
  });

  it('drops a pay that stopped coming', () => {
    expect(findPayday(salary.slice(0, 3), '2026-12-22')).toBeNull();
  });

  it('ignores a small monthly credit next to bigger income', () => {
    const cashback = [
      credit('c1', 50, '2026-10-05T10:00:00', 'Card cashback'),
      credit('c2', 50, '2026-11-05T10:00:00', 'Card cashback'),
      credit('c3', 50, '2026-12-05T10:00:00', 'Card cashback'),
    ];
    expect(findPayday([...cashback, credit('gift', 40000, '2026-11-20T10:00:00', 'Mom')], today)).toBeNull();
    expect(findPayday([...cashback, ...salary], today)!.source).toBe('ACME PAYROLL');
  });

  it('picks the larger of two monthly pays', () => {
    const rent = [
      credit('r1', 15000, '2026-10-05T10:00:00', 'Tenant'),
      credit('r2', 15000, '2026-11-05T10:00:00', 'Tenant'),
      credit('r3', 15000, '2026-12-05T10:00:00', 'Tenant'),
    ];
    expect(findPayday([...rent, ...salary], today)!.source).toBe('ACME PAYROLL');
    expect(findPayday(rent, today)!.nextDay).toBe('2027-01-05');
  });

  it('leaves out generic payer names, pending credits and income marked Not counted', () => {
    const named = (m: string) => salary.map((t) => ({ ...t, merchant: m }));
    expect(findPayday(named('UPI'), today)).toBeNull();
    expect(findPayday(named('Unknown'), today)).toBeNull();
    expect(findPayday(salary.map((t) => ({ ...t, isPending: true })), today)).toBeNull();
    expect(findPayday(salary.map((t) => ({ ...t, isTransfer: true })), today)).toBeNull();
  });

  it('files a pay dated without a time on its own day', () => {
    const p = findPayday(
      [credit('a', 50000, '2026-11-01T00:00:00.000Z', 'Stipend'), credit('b', 50000, '2026-12-01T00:00:00.000Z', 'Stipend')],
      today
    )!;
    expect(p.lastDay).toBe('2026-12-01');
  });
});

describe('copy', () => {
  it('counts down to payday', () => {
    expect(paydayCountdown(9)).toBe('in 9 days');
    expect(paydayCountdown(1)).toBe('tomorrow');
    expect(paydayCountdown(0)).toBe('today');
    expect(paydayCountdown(-1)).toBe('1 day late');
    expect(paydayCountdown(-3)).toBe('3 days late');
  });
  it('writes the date the same in every time zone', () => {
    expect(paydayDate('2027-01-01')).toBe('Fri, Jan 1');
    expect(paydayDate('2026-12-01', false)).toBe('Dec 1');
  });
});
