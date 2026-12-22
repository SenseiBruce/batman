import React from 'react';
import { motion } from 'framer-motion';
import { Transaction } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { monthCashFlow } from '../utils/cashFlow';
import { monthStart } from '../utils/localDate';

interface CashFlowCardProps {
  transactions: Transaction[];
  /** YYYY-MM, the month the Dashboard shows. */
  selectedMonth: string;
}

/**
 * Money in, money out and what was saved for the Dashboard's month, with the
 * change in savings against the month before. Hidden until there is income
 * or spending in either month.
 */
export const CashFlowCard: React.FC<CashFlowCardProps> = ({ transactions, selectedMonth }) => {
  const { formatAmount } = useCurrency();
  const { current, previous, hasData } = monthCashFlow(transactions, selectedMonth);
  if (!hasData) return null;

  const saved = current.net >= 0;
  const hasPrevious = previous.income > 0 || previous.spending > 0;
  const change = current.net - previous.net;
  const total = current.income + current.spending;
  const incomeShare = total > 0 ? (current.income / total) * 100 : 0;
  const monthLabel = monthStart(selectedMonth).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gray-800 p-5 rounded-2xl shadow-lg border border-gray-700 mb-6"
      data-testid="cash-flow-card"
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-white font-bold text-lg">Cash Flow</h3>
          <p className="text-gray-400 text-xs">Money in and out · {monthLabel}</p>
        </div>
        {current.savingsRate !== null && (
          <span
            className={`text-xs font-medium px-2 py-1 rounded-full ${
              saved ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'
            }`}
          >
            {saved ? `Saved ${current.savingsRate}% of income` : 'Spent more than came in'}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3 mb-4">
        <div className="bg-gray-900/50 p-3 rounded-xl">
          <p className="text-gray-400 text-xs mb-1">Income</p>
          <p className="text-green-400 font-bold" data-testid="cash-flow-income">
            {formatAmount(current.income)}
          </p>
        </div>
        <div className="bg-gray-900/50 p-3 rounded-xl">
          <p className="text-gray-400 text-xs mb-1">Spending</p>
          <p className="text-red-400 font-bold" data-testid="cash-flow-spending">
            {formatAmount(current.spending)}
          </p>
        </div>
        <div className="bg-gray-900/50 p-3 rounded-xl">
          <p className="text-gray-400 text-xs mb-1">{saved ? 'Saved' : 'Overspent'}</p>
          <p className={`font-bold ${saved ? 'text-white' : 'text-red-400'}`} data-testid="cash-flow-net">
            {formatAmount(Math.abs(current.net))}
          </p>
        </div>
      </div>

      <div
        className="h-2 bg-red-500/60 rounded-full overflow-hidden mb-3"
        role="img"
        aria-label={`Income is ${Math.round(incomeShare)}% of money in and out`}
      >
        <div className="h-full bg-green-500" style={{ width: `${incomeShare}%` }} />
      </div>

      <p className="text-gray-400 text-xs" data-testid="cash-flow-change">
        {!hasPrevious
          ? 'No income or spending the month before to compare.'
          : change === 0
            ? 'Same savings as the month before.'
            : `${formatAmount(Math.abs(change))} ${change > 0 ? 'more' : 'less'} saved than the month before.`}
        {current.income === 0 && ' No income recorded for this month: add salary or other money in from Add Transaction.'}
      </p>
    </motion.div>
  );
};
