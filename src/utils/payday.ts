import { Transaction } from '../types';
import { addDays, daysBetween } from './budgetPeriod';
import { localDay } from './localDate';
import { isIncome, isSpending } from './spending';

/** Your regular pay: when it last came, when the next one is due and how the month is going. */
export interface Payday {
  /** The payer's name as on the latest payment. */
  source: string;
  /** Middle amount of the recent payments. */
  usualAmount: number;
  /** The day the last pay came, YYYY-MM-DD. */
  lastDay: string;
  /** The day the next pay is expected, YYYY-MM-DD. */
  nextDay: string;
  /** Days from today to the next pay: 0 today, below 0 when it is late. */
  daysLeft: number;
  /** Days from the last pay to the next. */
  cycleDays: number;
  /** Spending from the last pay day up to today. */
  spentSince: number;
  /** Income from the last pay day up to today, the pay included. */
  inSince: number;
}

/** Names that say nothing about who paid. */
const GENERIC = new Set(['', 'unknown', 'other', 'others', 'na', 'n/a', 'upi', 'bank', 'credit', 'neft', 'imps']);
const payerKey = (name: string) => (name || '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Payments this many days apart count as monthly. */
const MIN_GAP = 25;
const MAX_GAP = 36;
/** A pay not seen for this long has stopped. */
const STALE_DAYS = 45;
/** The pay must be at least this share of all income over the last 90 days. */
const MIN_SHARE = 0.3;

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * The same day of the next month. A pay on the last day of a month is
 * expected on the last day of the next one (31 Oct, then 30 Nov, then 31 Dec).
 */
export function nextMonthlyDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const monthEnd = d === daysInMonth(y, m);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const last = daysInMonth(ny, nm);
  const nd = monthEnd ? last : Math.min(d, last);
  return `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

/**
 * Find a monthly pay (salary, stipend, pension) in your income: the same
 * payer about a month apart at least twice, the last time within 45 days,
 * and a good part of what came in lately. The largest such pay wins.
 */
export function findPayday(transactions: Transaction[], today: string): Payday | null {
  const from90 = addDays(today, -90);
  let income90 = 0;
  const byPayer = new Map<string, Map<string, { amount: number; name: string; time: number }>>();

  for (const t of transactions) {
    if (!isIncome(t) || t.isPending || !(t.amount > 0)) continue;
    const day = localDay(t.date);
    if (!day || day > today) continue;
    if (day > from90) income90 += t.amount;
    const key = payerKey(t.merchant);
    if (GENERIC.has(key)) continue;
    const days = byPayer.get(key) ?? new Map();
    byPayer.set(key, days);
    const time = new Date(t.date).getTime() || 0;
    const seen = days.get(day);
    if (seen) {
      seen.amount += t.amount;
      if (time >= seen.time) {
        seen.time = time;
        seen.name = t.merchant.trim();
      }
    } else {
      days.set(day, { amount: t.amount, name: t.merchant.trim(), time });
    }
  }

  let best: { usual: number; lastDay: string; name: string } | null = null;
  for (const days of byPayer.values()) {
    const recent = [...days.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-4);
    if (recent.length < 2) continue;
    const gaps = recent.slice(1).map(([day], i) => daysBetween(recent[i][0], day));
    if (!gaps.every((gap) => gap >= MIN_GAP && gap <= MAX_GAP)) continue;
    const [lastDay, last] = recent[recent.length - 1];
    if (daysBetween(lastDay, today) > STALE_DAYS) continue;
    const in90 = recent.filter(([day]) => day > from90).reduce((sum, [, p]) => sum + p.amount, 0);
    if (income90 <= 0 || in90 / income90 < MIN_SHARE) continue;
    const usual = median(recent.map(([, p]) => p.amount));
    if (!best || usual > best.usual) best = { usual, lastDay, name: last.name };
  }
  if (!best) return null;

  const { lastDay } = best;
  const nextDay = nextMonthlyDay(lastDay);
  let spentSince = 0;
  let inSince = 0;
  for (const t of transactions) {
    if (t.isPending) continue;
    const day = localDay(t.date);
    if (!day || day < lastDay || day > today) continue;
    if (isSpending(t)) spentSince += t.amount;
    else if (isIncome(t)) inSince += t.amount;
  }

  return {
    source: best.name,
    usualAmount: Math.round(best.usual * 100) / 100,
    lastDay,
    nextDay,
    daysLeft: daysBetween(today, nextDay),
    cycleDays: daysBetween(lastDay, nextDay),
    spentSince: Math.round(spentSince * 100) / 100,
    inSince: Math.round(inSince * 100) / 100,
  };
}

/** "in 9 days", "tomorrow", "today" or "3 days late". */
export function paydayCountdown(daysLeft: number): string {
  if (daysLeft === 0) return 'today';
  if (daysLeft === 1) return 'tomorrow';
  if (daysLeft > 1) return `in ${daysLeft} days`;
  const late = -daysLeft;
  return `${late} ${late === 1 ? 'day' : 'days'} late`;
}

/** "Thu, Jan 1" for a YYYY-MM-DD day, the same in every time zone. */
export function paydayDate(day: string, withWeekday = true): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    ...(withWeekday ? { weekday: 'short' as const } : {}),
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
