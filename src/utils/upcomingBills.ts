import { Subscription, upcomingDueDate } from '../services/subscriptionService';
import { addDays, daysBetween } from './budgetPeriod';

/** How many days ahead the Dashboard looks for bills, today included. */
export const UPCOMING_BILL_DAYS = 7;

export interface UpcomingBill {
  id: string;
  merchant: string;
  amount: number;
  /** YYYY-MM-DD of the next payment. */
  dueDay: string;
  /** 0 for today, 1 for tomorrow, and so on. */
  daysAway: number;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}/;

/**
 * Subscriptions whose next payment falls from today to `days - 1` days from now,
 * soonest first. A due date that has passed is first moved on to its next one,
 * the same way the Subscriptions page does, so a monthly plan never drops out
 * just because Subscriptions was not opened. Plans with no amount or no
 * readable due date are left out.
 */
export function upcomingBills(
  subs: Subscription[],
  today: string,
  days: number = UPCOMING_BILL_DAYS
): UpcomingBill[] {
  if (!DAY_RE.test(today) || days <= 0) return [];
  const lastDay = addDays(today, days - 1);
  const bills: UpcomingBill[] = [];
  for (const sub of subs) {
    if (!(sub.amount > 0)) continue;
    const match = DAY_RE.exec(upcomingDueDate(sub, today));
    if (!match) continue;
    const dueDay = match[0];
    if (dueDay < today || dueDay > lastDay) continue;
    bills.push({
      id: sub.id,
      merchant: sub.merchant,
      amount: sub.amount,
      dueDay,
      daysAway: daysBetween(today, dueDay),
    });
  }
  return bills.sort((a, b) => a.daysAway - b.daysAway || a.merchant.localeCompare(b.merchant));
}

/** Total of the bills, rounded to paise. */
export function upcomingBillsTotal(bills: UpcomingBill[]): number {
  return Math.round(bills.reduce((sum, bill) => sum + bill.amount, 0) * 100) / 100;
}

/** "Today", "Tomorrow" or "In 3 days". */
export function dueLabel(daysAway: number): string {
  if (daysAway <= 0) return 'Today';
  if (daysAway === 1) return 'Tomorrow';
  return `In ${daysAway} days`;
}
