import { Transaction } from '../types';
import { addDays } from './budgetPeriod';
import { localDay } from './localDate';
import { isSpending } from './spending';

/** One day of a month on the no-spend calendar. */
export type NoSpendDayState =
  | 'no-spend' // a day with no spending
  | 'spent' // a day with spending
  | 'today' // today, no spending so far
  | 'untracked'; // before the first transaction, or still to come

export interface NoSpendMonth {
  /** YYYY-MM */
  month: string;
  /** Every day of the month, in order. */
  days: { day: string; state: NoSpendDayState }[];
  /** Days that are over (or today) and tracked. */
  daysCounted: number;
  /** Tracked days with no spending, today included when nothing is spent yet. */
  noSpendDays: number;
  /** The longest run of no-spend days inside this month. */
  bestStreak: number;
  /**
   * Days in a row without spending, ending today (today counts while nothing
   * is spent). Runs back into earlier months. Only for the current month.
   */
  currentStreak: number | null;
}

const daysInMonth = (month: string): number => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** The local days on which something counted as spending. */
export function spendingDays(transactions: Transaction[]): Set<string> {
  const days = new Set<string>();
  for (const t of transactions) {
    if (!isSpending(t)) continue;
    const day = localDay(t.date);
    if (day) days.add(day);
  }
  return days;
}

/** The first local day with any transaction, or '' when there are none. */
export function firstTrackedDay(transactions: Transaction[]): string {
  let first = '';
  for (const t of transactions) {
    const day = localDay(t.date);
    if (day && (!first || day < first)) first = day;
  }
  return first;
}

/**
 * Days in a row with no spending, ending today. Today counts while nothing
 * has been spent; a day before tracking began ends the run.
 */
export function currentNoSpendStreak(transactions: Transaction[], today: string): number {
  const spent = spendingDays(transactions);
  const start = firstTrackedDay(transactions);
  if (!start || today < start) return 0;
  let streak = 0;
  let day = today;
  while (day >= start && !spent.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/**
 * The no-spend calendar for one month. Days before the first transaction
 * and days still to come are left out, so a new user is not told they had
 * a no-spend fortnight before they installed the app.
 */
export function noSpendMonth(transactions: Transaction[], month: string, today: string): NoSpendMonth {
  const spent = spendingDays(transactions);
  const start = firstTrackedDay(transactions);
  const total = daysInMonth(month);

  const days: NoSpendMonth['days'] = [];
  let daysCounted = 0;
  let noSpendDays = 0;
  let run = 0;
  let bestStreak = 0;

  for (let d = 1; d <= total; d += 1) {
    const day = `${month}-${String(d).padStart(2, '0')}`;
    let state: NoSpendDayState;
    if (!start || day < start || day > today) {
      state = 'untracked';
    } else if (spent.has(day)) {
      state = 'spent';
    } else {
      state = day === today ? 'today' : 'no-spend';
    }
    days.push({ day, state });

    if (state === 'untracked') {
      run = 0;
      continue;
    }
    daysCounted += 1;
    if (state === 'spent') {
      run = 0;
    } else {
      noSpendDays += 1;
      run += 1;
      bestStreak = Math.max(bestStreak, run);
    }
  }

  const isCurrentMonth = today.slice(0, 7) === month;
  return {
    month,
    days,
    daysCounted,
    noSpendDays,
    bestStreak,
    currentStreak: isCurrentMonth ? currentNoSpendStreak(transactions, today) : null,
  };
}
