import { Transaction } from '../types';
import { isIncome, isNotCounted, isSpending } from './spending';

/** Which kind of transaction the Transactions list shows; '' shows all. */
export type TxKindFilter = '' | 'spending' | 'income' | 'not-counted';

export const TX_KIND_OPTIONS: ReadonlyArray<{ value: TxKindFilter; label: string }> = [
  { value: '', label: 'All' },
  { value: 'spending', label: 'Spending' },
  { value: 'income', label: 'Income' },
  { value: 'not-counted', label: 'Not counted' },
];

/**
 * True when a transaction is of the chosen kind, by the same rules as the
 * Dashboard and budgets: spending is a counted expense, income is counted
 * money in, and not counted is a move between own accounts or a card bill.
 * Anything unknown shows everything.
 */
export function matchesKindFilter(
  tx: Pick<Transaction, 'type' | 'isTransfer'>,
  kind: string
): boolean {
  switch (kind) {
    case 'spending':
      return isSpending(tx);
    case 'income':
      return isIncome(tx);
    case 'not-counted':
      return isNotCounted(tx);
    default:
      return true;
  }
}
