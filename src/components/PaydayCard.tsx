import React from 'react';
import { motion } from 'framer-motion';
import { Transaction } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { localDay } from '../utils/localDate';
import { daysBetween } from '../utils/budgetPeriod';
import { findPayday, paydayCountdown, paydayDate } from '../utils/payday';

interface PaydayCardProps {
  transactions: Transaction[];
  /** Today as YYYY-MM-DD; defaults to the phone's date. For tests. */
  today?: string;
}

/**
 * Days to your next pay, found from a salary or other monthly income, with
 * what came in and went out since the last one. Hidden until such a pay shows
 * up twice about a month apart.
 */
export const PaydayCard: React.FC<PaydayCardProps> = ({
  transactions,
  today = localDay(new Date()),
}) => {
  const { formatAmount } = useCurrency();
  const payday = React.useMemo(() => findPayday(transactions, today), [transactions, today]);
  if (!payday) return null;

  const { daysLeft, cycleDays, lastDay, nextDay, inSince, spentSince } = payday;
  const late = daysLeft < 0;
  const elapsed = cycleDays > 0 ? Math.min(Math.max(daysBetween(lastDay, today) / cycleDays, 0), 1) : 1;
  const left = inSince - spentSince;
  const since = paydayDate(lastDay, false);

  let advice: string;
  if (late) advice = "Not seen yet. If it came in cash or to an account Jarvis doesn't read, add it in Add Transaction.";
  else if (daysLeft === 0) advice = 'Your pay is due today.';
  else if (left > 0)
    advice = `About ${formatAmount(left / daysLeft)} a day until payday keeps you within what came in since ${since}.`;
  else advice = `You've spent ${formatAmount(-left)} more than came in since ${since}.`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gray-800 p-5 rounded-2xl shadow-lg border border-gray-700 mb-6"
      data-testid="payday-card"
    >
      <div className="flex justify-between items-start gap-3 mb-3">
        <div className="min-w-0">
          <h3 className="text-white font-bold text-lg">Payday</h3>
          <p className="text-gray-400 text-xs truncate">
            {payday.source}, usually {formatAmount(payday.usualAmount)}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className={`font-bold text-lg ${late ? 'text-orange-400' : 'text-green-400'}`}>
            {paydayCountdown(daysLeft)}
          </p>
          <p className="text-gray-400 text-xs">
            {late ? 'expected' : 'around'} {paydayDate(nextDay)}
          </p>
        </div>
      </div>

      <div
        className="h-2 bg-gray-700 rounded-full overflow-hidden mb-3"
        role="progressbar"
        aria-label="Time since your last pay"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(elapsed * 100)}
      >
        <div className="h-full bg-green-500" style={{ width: `${elapsed * 100}%` }} />
      </div>

      <div className="flex justify-between text-sm mb-2">
        <span className="text-gray-400">Since {since}</span>
        <span className="text-gray-300">
          <span className="text-green-400">+{formatAmount(inSince)}</span>
          {' · '}
          <span className="text-red-400">−{formatAmount(spentSince)}</span>
        </span>
      </div>
      <p className={`text-xs ${!late && daysLeft > 0 && left <= 0 ? 'text-orange-400' : 'text-gray-400'}`}>
        {advice}
      </p>
    </motion.div>
  );
};
