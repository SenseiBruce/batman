import { Transaction } from '../types';

/**
 * A transaction marked as not spending or income: money moved between your
 * own accounts, or a credit card bill whose purchases are already counted.
 * It stays in the list but leaves totals, budgets, charts and predictions.
 */
export function isNotCounted(t: Pick<Transaction, 'isTransfer'>): boolean {
  return t.isTransfer === true;
}

/** An expense that counts towards spending and budgets. */
export function isSpending(t: Pick<Transaction, 'type' | 'isTransfer'>): boolean {
  return t.type === 'debit' && !isNotCounted(t);
}

/** Money in that counts as income. */
export function isIncome(t: Pick<Transaction, 'type' | 'isTransfer'>): boolean {
  return t.type === 'credit' && !isNotCounted(t);
}
