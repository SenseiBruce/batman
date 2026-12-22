import React from 'react';
import { motion } from 'framer-motion';
import { Transaction } from '../types';
import { localDay, monthStart } from '../utils/localDate';
import { NoSpendDayState, noSpendMonth } from '../utils/noSpendDays';

interface NoSpendDaysCardProps {
  transactions: Transaction[];
  /** YYYY-MM */
  selectedMonth: string;
  /** Today as YYYY-MM-DD; defaults to the phone's date. For tests. */
  today?: string;
}

const DOT: Record<NoSpendDayState, string> = {
  'no-spend': 'bg-green-500',
  today: 'bg-green-500/50 ring-1 ring-green-400',
  spent: 'bg-gray-600',
  untracked: 'bg-gray-800 border border-gray-700',
};

const STATE_LABEL: Record<NoSpendDayState, string> = {
  'no-spend': 'no spending',
  today: 'no spending so far today',
  spent: 'spent',
  untracked: 'not tracked',
};

const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

/**
 * Days without any spending in a month: how many, the current streak and the
 * best run, with a dot for each day. Income and Not counted payments don't
 * break a streak.
 */
export const NoSpendDaysCard: React.FC<NoSpendDaysCardProps> = ({
  transactions,
  selectedMonth,
  today = localDay(new Date()),
}) => {
  const view = noSpendMonth(transactions, selectedMonth, today);
  if (view.daysCounted === 0) return null;

  const monthName = monthStart(selectedMonth).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const streak = view.currentStreak;
  const todayClear = view.days.some((d) => d.state === 'today');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gray-800 p-5 rounded-2xl shadow-lg border border-gray-700 mb-6"
      data-testid="no-spend-card"
    >
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="text-white font-bold text-lg">No-spend days</h3>
          <p className="text-gray-400 text-xs">{monthName}</p>
        </div>
        <div className="text-right">
          <p className="text-green-400 font-bold text-2xl" data-testid="no-spend-count">
            {view.noSpendDays}
            <span className="text-gray-400 text-sm font-normal"> of {view.daysCounted} days</span>
          </p>
          <p className="text-gray-400 text-xs">without spending</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 mb-3" aria-label="Days of the month">
        {view.days.map(({ day, state }) => (
          <span
            key={day}
            role="img"
            aria-label={`${dayLabel(day)}: ${STATE_LABEL[state]}`}
            title={`${dayLabel(day)}: ${STATE_LABEL[state]}`}
            className={`w-3.5 h-3.5 rounded-sm ${DOT[state]}`}
            data-state={state}
          />
        ))}
      </div>

      <div className="space-y-1 text-sm">
        {streak !== null && (
          <p className="text-gray-200" data-testid="no-spend-streak">
            {streak > 0
              ? `🔥 ${streak}-day no-spend streak${todayClear ? ' (today so far)' : ''}`
              : 'You spent today. A day without spending starts a new streak.'}
          </p>
        )}
        {view.bestStreak > 1 && (
          <p className="text-gray-400 text-xs" data-testid="no-spend-best">
            Best run this month: {view.bestStreak} days in a row
          </p>
        )}
      </div>
    </motion.div>
  );
};
