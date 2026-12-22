import React, { useMemo, useState } from 'react';
import { Category, Transaction } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { localDay } from '../utils/localDate';
import { shareText } from '../services/shareService';
import {
  buildYearReview,
  changeFromLastYear,
  monthName,
  yearReviewShareText,
  yearsWithData,
} from '../utils/yearReview';

interface YearInReviewProps {
  transactions: Transaction[];
  categories: Category[];
  onBack: () => void;
  /** Today as YYYY-MM-DD; defaults to the phone's date. For tests. */
  today?: string;
}

const Tile: React.FC<{ label: string; value: string; tone?: string; testId?: string }> = ({
  label,
  value,
  tone = 'text-white',
  testId,
}) => (
  <div className="bg-gray-900/50 p-3 rounded-xl" data-testid={testId}>
    <p className="text-gray-400 text-xs mb-1">{label}</p>
    <p className={`font-bold text-lg ${tone}`}>{value}</p>
  </div>
);

const dayLabel = (date: string) =>
  new Date(`${localDay(date)}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });

/** A look back at one year: totals, months, top categories and merchants. */
const YearInReview: React.FC<YearInReviewProps> = ({
  transactions,
  categories,
  onBack,
  today = localDay(new Date()),
}) => {
  const { formatAmount } = useCurrency();
  const thisYear = Number(today.slice(0, 4));
  const years = useMemo(() => yearsWithData(transactions), [transactions]);
  const firstYear = years.length > 0 ? Math.min(...years, thisYear) : thisYear;
  const [year, setYear] = useState(thisYear);
  const [shareNote, setShareNote] = useState('');

  const review = useMemo(() => buildYearReview(transactions, year, today), [transactions, year, today]);
  const change = changeFromLastYear(review);
  const isThisYear = year === thisYear;
  const maxMonth = Math.max(...review.months.map((m) => m.spent), 0);
  const colorOf = (name: string) => categories.find((c) => c.name === name)?.color ?? '#6b7280';

  const handleShare = async () => {
    const outcome = await shareText(yearReviewShareText(review, formatAmount, today), `My ${year} with Jarvis`);
    setShareNote(outcome === 'copied' ? 'Summary copied' : outcome === 'failed' ? 'Could not share the summary' : '');
  };

  return (
    <div className="pb-24 pt-6 px-4 max-w-lg mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="p-2 text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg"
        >
          ‹
        </button>
        <h1 className="text-2xl font-bold text-white flex-1">Year in review</h1>
      </div>

      <div className="flex items-center justify-between bg-gray-800 p-2 rounded-lg border border-gray-700 mb-4">
        <button
          type="button"
          aria-label="Previous year"
          disabled={year <= firstYear}
          onClick={() => setYear((y) => y - 1)}
          className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg disabled:opacity-30"
        >
          ‹
        </button>
        <span className="font-semibold text-white" data-testid="review-year">
          {year}
          {isThisYear ? ' so far' : ''}
        </span>
        <button
          type="button"
          aria-label="Next year"
          disabled={year >= thisYear}
          onClick={() => setYear((y) => y + 1)}
          className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg disabled:opacity-30"
        >
          ›
        </button>
      </div>

      {review.paymentCount === 0 && review.income === 0 ? (
        <div className="bg-gray-800 p-6 rounded-2xl border border-gray-700 text-center text-gray-400" data-testid="review-empty">
          No transactions in {year}.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-gray-800 p-5 rounded-2xl border border-gray-700">
            <p className="text-gray-400 text-sm">Spent in {year}{isThisYear ? ' so far' : ''}</p>
            <p className="text-white font-bold text-3xl" data-testid="review-spent">
              {formatAmount(review.spent)}
            </p>
            <p className="text-gray-400 text-xs mt-1">
              {review.paymentCount} {review.paymentCount === 1 ? 'payment' : 'payments'}
              {review.trackedMonths > 0 ? ` · ${formatAmount(Math.round(review.averageMonth))} a month on average` : ''}
            </p>
            {change !== null && (
              <p className={`text-sm mt-2 ${change > 0 ? 'text-red-400' : 'text-green-400'}`} data-testid="review-change">
                {change === 0
                  ? `Same as ${year - 1}`
                  : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${year - 1}${isThisYear ? ' by this date' : ''}`}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 mt-4">
              <Tile label="Income" value={formatAmount(review.income)} tone="text-green-400" testId="review-income" />
              <Tile
                label={review.saved >= 0 ? 'Saved' : 'Spent more than earned'}
                value={`${formatAmount(Math.abs(review.saved))}${
                  review.savingsRate !== null && review.saved >= 0 ? ` · ${Math.round(review.savingsRate)}%` : ''
                }`}
                tone={review.saved >= 0 ? 'text-green-400' : 'text-red-400'}
                testId="review-saved"
              />
            </div>
          </div>

          <div className="bg-gray-800 p-5 rounded-2xl border border-gray-700">
            <h3 className="text-white font-bold mb-3">Month by month</h3>
            <div className="flex items-end gap-1 h-28" aria-label="Spending by month">
              {review.months.map((m) => {
                const height = maxMonth > 0 ? Math.max((m.spent / maxMonth) * 100, m.spent > 0 ? 4 : 0) : 0;
                const busiest = review.busiestMonth?.month === m.month;
                return (
                  <div key={m.month} className="flex-1 flex flex-col items-center justify-end h-full">
                    <div
                      role="img"
                      aria-label={`${monthName(m.month)}: ${formatAmount(m.spent)}`}
                      title={`${monthName(m.month)}: ${formatAmount(m.spent)}`}
                      className={`w-full rounded-t ${busiest ? 'bg-orange-400' : 'bg-blue-500'}`}
                      style={{ height: `${height}%` }}
                    />
                    <span className="text-[10px] text-gray-500 mt-1">{monthName(m.month, 'short').slice(0, 1)}</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 space-y-1 text-sm">
              {review.busiestMonth && (
                <p className="text-gray-300" data-testid="review-busiest">
                  Biggest month: {monthName(review.busiestMonth.month)} · {formatAmount(review.busiestMonth.spent)}
                </p>
              )}
              {review.quietestMonth && review.quietestMonth.month !== review.busiestMonth?.month && (
                <p className="text-gray-300" data-testid="review-quietest">
                  Quietest month: {monthName(review.quietestMonth.month)} · {formatAmount(review.quietestMonth.spent)}
                </p>
              )}
              {review.biggest && (
                <p className="text-gray-300" data-testid="review-biggest">
                  Biggest payment: {review.biggest.merchant} · {formatAmount(review.biggest.amount)} on{' '}
                  {dayLabel(review.biggest.date)}
                </p>
              )}
            </div>
          </div>

          {review.topCategories.length > 0 && (
            <div className="bg-gray-800 p-5 rounded-2xl border border-gray-700">
              <h3 className="text-white font-bold mb-3">Where it went</h3>
              <div className="space-y-3">
                {review.topCategories.map((c) => (
                  <div key={c.name} data-testid="review-category">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-gray-200">{c.name}</span>
                      <span className="text-gray-400">
                        {formatAmount(c.amount)} · {Math.round(c.share)}%
                      </span>
                    </div>
                    <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div className="h-full" style={{ width: `${c.share}%`, backgroundColor: colorOf(c.name) }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {review.topMerchants.length > 0 && (
            <div className="bg-gray-800 p-5 rounded-2xl border border-gray-700">
              <h3 className="text-white font-bold mb-3">Top merchants</h3>
              <ol className="space-y-2">
                {review.topMerchants.map((m, i) => (
                  <li key={m.name} className="flex justify-between text-sm" data-testid="review-merchant">
                    <span className="text-gray-200">
                      {i + 1}. {m.name}
                      <span className="text-gray-500 text-xs">
                        {' '}
                        · {m.count} {m.count === 1 ? 'payment' : 'payments'}
                      </span>
                    </span>
                    <span className="text-gray-300">{formatAmount(m.amount)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          <button
            type="button"
            onClick={handleShare}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium"
          >
            Share summary
          </button>
          {shareNote && <p className="text-center text-xs text-gray-400">{shareNote}</p>}
        </div>
      )}
    </div>
  );
};

export default YearInReview;
