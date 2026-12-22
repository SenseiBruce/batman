import { Transaction } from '../types';

/**
 * True when the Transactions search box text matches a transaction's merchant,
 * category, amount or note, ignoring case. A blank search matches everything.
 */
export function matchesTransactionSearch(
  tx: Pick<Transaction, 'merchant' | 'category' | 'amount' | 'note'>,
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    tx.merchant.toLowerCase().includes(q) ||
    tx.category.toLowerCase().includes(q) ||
    tx.amount.toString().includes(q) ||
    (tx.note ?? '').toLowerCase().includes(q)
  );
}
