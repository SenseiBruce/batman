import { describe, expect, it } from 'vitest';
import type { Category, Transaction } from '../types';
import {
  addDays,
  budgetPeriodOf,
  daysLeftInPeriod,
  formatPeriodRange,
  monthlyShare,
  periodRange,
  previousPeriod,
  shiftPeriod,
  spentInPeriod,
} from './budgetPeriod';

const debit = (id: string, amount: number, date: string, category = 'Food'): Transaction => ({
  id,
  amount,
  type: 'debit',
  category,
  merchant: id,
  date,
  isManual: true,
});

const cat = (budget: number, period?: 'weekly' | 'monthly' | 'yearly'): Category => ({
  id: 'food',
  name: 'Food',
  color: '#fff',
  icon: '🍔',
  budget,
  budgetConfig: period
    ? { period, rollover: false, alerts: { enabled: true, threshold: 80 } }
    : undefined,
});

describe('periodRange', () => {
  it('runs a week from Monday to Sunday', () => {
    // 22 Dec 2026 is a Tuesday.
    expect(periodRange('weekly', '2026-12-22')).toEqual({
      period: 'weekly',
      start: '2026-12-21',
      end: '2026-12-27',
      key: '2026-12-21',
    });
    // Sunday belongs to the week that started the Monday before.
    expect(periodRange('weekly', '2026-12-27').start).toBe('2026-12-21');
    expect(periodRange('weekly', '2026-12-28').start).toBe('2026-12-28');
  });

  it('crosses months and years cleanly', () => {
    const week = periodRange('weekly', '2027-01-01');
    expect(week.start).toBe('2026-12-28');
    expect(week.end).toBe('2027-01-03');
    expect(periodRange('weekly', '2026-03-01')).toMatchObject({ start: '2026-02-23', end: '2026-03-01' });
  });

  it('gives calendar months and years', () => {
    expect(periodRange('monthly', '2028-02-10')).toEqual({
      period: 'monthly',
      start: '2028-02-01',
      end: '2028-02-29',
      key: '2028-02',
    });
    expect(periodRange('yearly', '2026-06-30')).toEqual({
      period: 'yearly',
      start: '2026-01-01',
      end: '2026-12-31',
      key: '2026',
    });
  });

  it('steps back and forward', () => {
    const week = periodRange('weekly', '2026-12-22');
    expect(previousPeriod(week).start).toBe('2026-12-14');
    expect(shiftPeriod(week, -2).start).toBe('2026-12-07');
    expect(shiftPeriod(periodRange('monthly', '2026-12-22'), 1).key).toBe('2027-01');
    expect(shiftPeriod(periodRange('monthly', '2026-03-31'), -1).key).toBe('2026-02');
    expect(previousPeriod(periodRange('yearly', '2026-05-05')).key).toBe('2025');
  });
});

describe('days', () => {
  it('adds days across month ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts days left including today', () => {
    const week = periodRange('weekly', '2026-12-22');
    expect(daysLeftInPeriod(week, '2026-12-21')).toBe(7);
    expect(daysLeftInPeriod(week, '2026-12-27')).toBe(1);
    expect(daysLeftInPeriod(week, '2026-12-28')).toBe(0);
    expect(daysLeftInPeriod(week, '2026-12-01')).toBe(7);
  });
});

describe('spentInPeriod', () => {
  it('counts spending of one category on the days of the period', () => {
    const week = periodRange('weekly', '2026-12-22');
    const txs = [
      debit('sun-before', 50, '2026-12-20T10:00:00'),
      debit('mon', 100, '2026-12-21T09:00:00'),
      debit('sun', 30, '2026-12-27T23:30:00'),
      debit('bank-date', 20, '2026-12-27T00:00:00.000Z'),
      debit('next-mon', 999, '2026-12-28T00:10:00'),
      debit('other', 70, '2026-12-22T09:00:00', 'Travel'),
      { ...debit('income', 500, '2026-12-22T09:00:00'), type: 'credit' as const },
      { ...debit('moved', 400, '2026-12-22T09:00:00'), isTransfer: true },
    ];
    expect(spentInPeriod('Food', txs, week)).toBe(150);
  });
});

describe('budgetPeriodOf', () => {
  it('treats a missing or unknown period as monthly', () => {
    expect(budgetPeriodOf(cat(100))).toBe('monthly');
    expect(budgetPeriodOf(cat(100, 'weekly'))).toBe('weekly');
    expect(
      budgetPeriodOf({ budgetConfig: { period: 'daily' as any, rollover: false, alerts: { enabled: true, threshold: 80 } } })
    ).toBe('monthly');
  });
});

describe('monthlyShare', () => {
  it('keeps a monthly budget as it is', () => {
    expect(monthlyShare(cat(5000), '2026-02')).toBe(5000);
    expect(monthlyShare(cat(5000, 'monthly'), '2026-02')).toBe(5000);
  });

  it('counts a weekly budget for each day of the month, not a quarter of it', () => {
    expect(monthlyShare(cat(700, 'weekly'), '2026-02')).toBe(2800);
    expect(monthlyShare(cat(700, 'weekly'), '2026-12')).toBe(3100);
  });

  it('counts a yearly budget for each day of its year', () => {
    expect(monthlyShare(cat(36500, 'yearly'), '2026-01')).toBe(3100);
    expect(monthlyShare(cat(36600, 'yearly'), '2028-02')).toBe(2900);
  });
});

describe('formatPeriodRange', () => {
  it('names the first and last day', () => {
    expect(formatPeriodRange(periodRange('weekly', '2026-12-22'))).toBe('Dec 21 – Dec 27');
  });
});
