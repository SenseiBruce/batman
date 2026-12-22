import React from 'react';
import { Transaction } from '../types';
import { QuickPick, quickPicks } from '../utils/quickPicks';

interface QuickPicksProps {
  transactions: Transaction[];
  /** YYYY-MM-DD in the phone's own time zone. */
  today: string;
  formatAmount: (amount: number) => string;
  onPick: (pick: QuickPick) => void;
}

/**
 * "Add again": the entries you add by hand most often, one tap to fill the
 * form with the same payee, amount, category and kind. Nothing is saved
 * until you press Save.
 */
export const QuickPicks: React.FC<QuickPicksProps> = ({
  transactions,
  today,
  formatAmount,
  onPick,
}) => {
  const picks = React.useMemo(() => quickPicks(transactions, today), [transactions, today]);
  if (picks.length === 0) return null;

  return (
    <section aria-label="Add again">
      <p className="text-sm text-gray-400 mb-2">Add again</p>
      <div className="flex flex-wrap gap-2">
        {picks.map((pick) => {
          const amount = formatAmount(pick.amount);
          const income = pick.type === 'credit';
          return (
            <button
              key={pick.key}
              type="button"
              onClick={() => onPick(pick)}
              aria-label={`Fill in ${pick.merchant}, ${amount}${income ? ', income' : ''}`}
              className="max-w-full flex items-center gap-1.5 bg-gray-800 border border-gray-700 hover:border-blue-500 rounded-full px-3 py-1.5 text-sm text-white transition-colors"
            >
              <span className="truncate">{pick.merchant}</span>
              <span className={income ? 'text-green-300' : 'text-gray-400'}>
                {income ? '+' : ''}
                {amount}
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-gray-500 mt-2">Tap to fill in the form, then check the date and save.</p>
    </section>
  );
};
