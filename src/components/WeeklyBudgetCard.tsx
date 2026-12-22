import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Category, Transaction } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { localDay } from '../utils/localDate';
import {
  addDays,
  budgetPeriodOf,
  daysLeftInPeriod,
  formatPeriodRange,
  periodRange,
  spentInPeriod,
} from '../utils/budgetPeriod';
import { alertsOn, alertThreshold, periodBudget } from '../utils/categoryBudget';
import { budgetAlertLevel } from '../utils/budgetAlerts';

interface WeeklyBudgetCardProps {
  categories: Category[];
  transactions: Transaction[];
  /** Today as YYYY-MM-DD; defaults to the phone's date. For tests. */
  today?: string;
}

const LEVEL_COLOR = {
  over: 'bg-red-500',
  critical: 'bg-orange-500',
  warning: 'bg-yellow-500',
} as const;

/**
 * The weekly budget view: spending against every weekly budget for one week
 * (Monday to Sunday), this week by default, with arrows to look back.
 */
export const WeeklyBudgetCard: React.FC<WeeklyBudgetCardProps> = ({
  categories,
  transactions,
  today = localDay(new Date()),
}) => {
  const { formatAmount } = useCurrency();
  const [weeksBack, setWeeksBack] = useState(0);

  const weekly = categories.filter((c) => budgetPeriodOf(c) === 'weekly');
  if (weekly.length === 0) return null;

  const isThisWeek = weeksBack === 0;
  const week = periodRange('weekly', addDays(today, -7 * weeksBack));
  const rows = weekly.map((cat) => {
    const spent = spentInPeriod(cat.name, transactions, week);
    // The carried-over amount belongs to this week only.
    const budget = isThisWeek ? periodBudget(cat) : cat.budget;
    const level = alertsOn(cat) ? budgetAlertLevel(spent, budget, alertThreshold(cat)) : null;
    return { cat, spent, budget, level };
  });

  const totalBudget = rows.reduce((sum, r) => sum + r.budget, 0);
  const totalSpent = rows.reduce((sum, r) => sum + r.spent, 0);
  const remaining = totalBudget - totalSpent;
  const progress = totalBudget > 0 ? Math.min((totalSpent / totalBudget) * 100, 100) : 0;
  const daysLeft = isThisWeek ? daysLeftInPeriod(week, today) : 0;
  const safeDaily = daysLeft > 0 && remaining > 0 ? remaining / daysLeft : 0;
  const totalLevel = budgetAlertLevel(totalSpent, totalBudget, 75);
  const barColor = totalLevel ? LEVEL_COLOR[totalLevel] : 'bg-green-500';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gray-800 p-5 rounded-2xl shadow-lg border border-gray-700 mb-6"
      data-testid="weekly-budget-card"
    >
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-white font-bold text-lg">Weekly Budget</h3>
          <p className="text-gray-400 text-xs">
            {isThisWeek ? 'This week' : weeksBack === 1 ? 'Last week' : `${weeksBack} weeks ago`} ·{' '}
            {formatPeriodRange(week)}
          </p>
        </div>
        <div className="flex items-center gap-1 no-capture">
          <button
            type="button"
            aria-label="Previous week"
            onClick={() => setWeeksBack((n) => n + 1)}
            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next week"
            disabled={isThisWeek}
            onClick={() => setWeeksBack((n) => Math.max(0, n - 1))}
            className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg disabled:opacity-30"
          >
            ›
          </button>
        </div>
      </div>

      <div className="mb-4">
        <div className="flex justify-between text-sm mb-2">
          <span className="text-gray-400">
            {formatAmount(totalSpent)} of {formatAmount(totalBudget)}
          </span>
          <span className="text-white font-medium">{Math.round(progress)}%</span>
        </div>
        <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
          <div className={`h-full ${barColor}`} style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="bg-gray-900/50 p-3 rounded-xl">
          <p className="text-gray-400 text-xs mb-1">{remaining < 0 ? 'Over by' : 'Left'}</p>
          <p className={`font-bold text-lg ${remaining < 0 ? 'text-red-400' : 'text-green-400'}`}>
            {formatAmount(Math.abs(remaining))}
          </p>
        </div>
        <div className="bg-gray-900/50 p-3 rounded-xl">
          <p className="text-gray-400 text-xs mb-1">
            {isThisWeek ? `Safe daily spend · ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` : 'Daily average'}
          </p>
          <p className="text-white font-bold text-lg">
            {formatAmount(Math.round(isThisWeek ? safeDaily : totalSpent / 7))}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        {rows.map(({ cat, spent, budget, level }) => {
          const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
          return (
            <div key={cat.id} data-testid={`weekly-row-${cat.id}`}>
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-200">
                  {cat.icon} {cat.name}
                </span>
                <span className={level === 'over' ? 'text-red-400' : 'text-gray-400'}>
                  {formatAmount(spent)} / {formatAmount(budget)}
                </span>
              </div>
              <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full ${level ? LEVEL_COLOR[level] : 'bg-blue-500'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
};
