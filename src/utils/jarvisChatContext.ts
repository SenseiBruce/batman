import { CURRENCIES, type CurrencyCode } from '../contexts/CurrencyContext';
import { Transaction } from '../types';
import { localDay, localMonth } from './localDate';
import { isIncome, isSpending } from './spending';

/** How a transaction counts, by the same rules as the rest of the app. */
export type ChatKind = 'spending' | 'income' | 'not counted';

export interface ChatTransaction {
  date: string;
  merchant: string;
  amount: number;
  category: string;
  kind: ChatKind;
}

export interface ChatMonthTotals {
  month: string;
  spending: number;
  income: number;
  spendingByCategory: Record<string, number>;
}

export interface JarvisChatContext {
  today: string;
  currency: { code: CurrencyCode; symbol: string; name: string };
  transactions: ChatTransaction[];
  monthTotals: ChatMonthTotals[];
}

export function chatKind(t: Pick<Transaction, 'type' | 'isTransfer'>): ChatKind {
  if (isSpending(t)) return 'spending';
  if (isIncome(t)) return 'income';
  return 'not counted';
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What Jarvis chat is told about the user's money. Each transaction carries
 * its local calendar day and whether it counts as spending, income or
 * neither (marked "not spending or income"), and the monthly totals are
 * worked out here with the same rules as the Dashboard and Insights, so the
 * chat's answers match the rest of the app.
 */
export function buildJarvisChatContext(
  transactions: Transaction[],
  currencyCode: CurrencyCode = 'INR',
  now: Date = new Date()
): JarvisChatContext {
  const meta = CURRENCIES[currencyCode] ?? CURRENCIES.INR;
  const code = CURRENCIES[currencyCode] ? currencyCode : 'INR';

  const rows: ChatTransaction[] = [];
  const months = new Map<string, ChatMonthTotals>();

  for (const t of transactions) {
    const date = localDay(t.date);
    if (!date) continue;
    const kind = chatKind(t);
    const amount = Number(t.amount) || 0;
    rows.push({ date, merchant: t.merchant, amount, category: t.category, kind });

    if (kind === 'not counted') continue;
    const month = localMonth(t.date);
    let totals = months.get(month);
    if (!totals) {
      totals = { month, spending: 0, income: 0, spendingByCategory: {} };
      months.set(month, totals);
    }
    if (kind === 'spending') {
      totals.spending += amount;
      totals.spendingByCategory[t.category] = (totals.spendingByCategory[t.category] ?? 0) + amount;
    } else {
      totals.income += amount;
    }
  }

  const monthTotals = [...months.values()]
    .sort((a, b) => b.month.localeCompare(a.month))
    .map(m => ({
      month: m.month,
      spending: round2(m.spending),
      income: round2(m.income),
      spendingByCategory: Object.fromEntries(
        Object.entries(m.spendingByCategory)
          .sort(([, a], [, b]) => b - a)
          .map(([category, amount]) => [category, round2(amount)])
      ),
    }));

  rows.sort((a, b) => b.date.localeCompare(a.date));

  return {
    today: localDay(now),
    currency: { code, symbol: meta.symbol, name: meta.name },
    transactions: rows,
    monthTotals,
  };
}
