import { Transaction } from '../types';
import { localMonth, shiftMonth } from './localDate';
import { isIncome, isSpending } from './spending';

export interface MonthCashFlow {
  month: string;
  income: number;
  spending: number;
  /** Income minus spending: what was saved (or overspent, when negative). */
  net: number;
  /** Share of income kept, in whole percent; null when there was no income. */
  savingsRate: number | null;
}

export interface CashFlowSummary {
  current: MonthCashFlow;
  previous: MonthCashFlow;
  /** Months that had any counted transaction, so the card can stay hidden for a new user. */
  hasData: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function cashFlowFor(transactions: Transaction[], month: string): MonthCashFlow {
  let income = 0;
  let spending = 0;
  for (const t of transactions) {
    if (localMonth(t.date) !== month) continue;
    const amount = Number(t.amount) || 0;
    if (isIncome(t)) income += amount;
    else if (isSpending(t)) spending += amount;
  }
  income = round2(income);
  spending = round2(spending);
  const net = round2(income - spending);
  const savingsRate = income > 0 ? Math.round((net / income) * 100) : null;
  return { month, income, spending, net, savingsRate };
}

/**
 * Money in and out for a month (YYYY-MM, local calendar) and the month
 * before, by the same rules as the rest of the app: a transaction marked as
 * not spending or income counts as neither. Spending matches the Dashboard's
 * total for the month.
 */
export function monthCashFlow(transactions: Transaction[], month: string): CashFlowSummary {
  const current = cashFlowFor(transactions, month);
  const previous = cashFlowFor(transactions, shiftMonth(month, -1));
  const hasData = current.income > 0 || current.spending > 0 || previous.income > 0 || previous.spending > 0;
  return { current, previous, hasData };
}
