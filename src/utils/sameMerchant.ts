import { Transaction } from '../types';
import { isLearnableMerchant, normalizeMerchant } from '../services/merchantLearningService';

/**
 * Other saved transactions from the same merchant (same name, ignoring case
 * and spacing) that are not in the given category yet. Transactions waiting
 * in the review queue are left to that queue.
 */
export function otherFromSameMerchant(
  transactions: Transaction[],
  changed: Transaction,
  category: string
): Transaction[] {
  if (!isLearnableMerchant(changed.merchant)) return [];
  const key = normalizeMerchant(changed.merchant);
  return transactions.filter(
    (t) =>
      t.id !== changed.id &&
      !t.isPending &&
      t.category !== category &&
      normalizeMerchant(t.merchant) === key
  );
}

/** "Also move 3 other Swiggy transactions to Food & Dining?" */
export function sameMerchantPrompt(merchant: string, count: number, category: string): string {
  const noun = count === 1 ? 'transaction' : 'transactions';
  return `Also move ${count} other ${merchant.trim()} ${noun} to ${category}? New ones from ${merchant.trim()} will go there too.`;
}
