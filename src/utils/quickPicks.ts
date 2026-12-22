import { Transaction, TransactionType } from '../types';
import { addDays } from './budgetPeriod';
import { localDay } from './localDate';

/** Payee names match whatever the case and spacing. */
const payeeKey = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim();

/** One entry you added by hand that Add Transaction can fill in again. */
export interface QuickPick {
  key: string;
  type: TransactionType;
  merchant: string;
  amount: number;
  category: string;
  /** How many times it was added in the window. */
  count: number;
  /** The last day it was added, YYYY-MM-DD. */
  lastDay: string;
}

export interface QuickPickOptions {
  /** Most picks to return. */
  limit?: number;
  /** Only entries from this many days back count. */
  windowDays?: number;
}

/**
 * The entries you add by hand most often (same expense or income, payee and
 * amount), most used first and the most recent first among equals. Only
 * manual entries count: SMS payments arrive by themselves. Each pick takes
 * the payee spelling and category of its latest entry.
 */
export function quickPicks(
  transactions: Transaction[],
  today: string,
  { limit = 6, windowDays = 90 }: QuickPickOptions = {}
): QuickPick[] {
  const from = addDays(today, -windowDays);
  const picks = new Map<string, QuickPick & { lastTime: number }>();

  for (const t of transactions) {
    if (!t.isManual || t.isPending) continue;
    const merchant = (t.merchant || '').trim();
    if (!merchant || !(t.amount > 0)) continue;
    const day = localDay(t.date);
    if (!day || day < from || day > today) continue;

    const time = new Date(t.date).getTime() || 0;
    const amount = Math.round(t.amount * 100) / 100;
    const key = `${t.type}|${payeeKey(merchant)}|${amount.toFixed(2)}`;
    const seen = picks.get(key);
    if (!seen) {
      picks.set(key, {
        key,
        type: t.type,
        merchant,
        amount,
        category: t.category,
        count: 1,
        lastDay: day,
        lastTime: time,
      });
      continue;
    }
    seen.count += 1;
    if (time > seen.lastTime) {
      seen.lastTime = time;
      seen.lastDay = day;
      seen.merchant = merchant;
      seen.category = t.category;
    }
  }

  return [...picks.values()]
    .sort((a, b) => b.count - a.count || b.lastTime - a.lastTime)
    .slice(0, Math.max(0, limit))
    .map(({ lastTime: _lastTime, ...pick }) => pick);
}
