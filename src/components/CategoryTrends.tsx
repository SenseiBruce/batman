import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Transaction, Category } from '../types';
import { monthStart } from '../utils/localDate';
import { useCurrency } from '../contexts/CurrencyContext';
import {
    categoryTrendRows,
    compareWithUsual,
    describePace,
    recentMonths,
    topCategories,
    type CategoryPaceStatus,
} from '../utils/categoryTrends';

interface CategoryTrendsProps {
    transactions: Transaction[];
    categories: Category[];
    /** For tests: the day treated as today. */
    now?: Date;
}

const ROWS_SHOWN = 5;

const statusColor: Record<CategoryPaceStatus, string> = {
    above: 'text-red-400',
    ahead: 'text-orange-400',
    new: 'text-blue-400',
    steady: 'text-gray-400',
    lower: 'text-green-400',
};

const monthLabel = (month: string) => monthStart(month).toLocaleDateString('en-US', { month: 'short' });

const CategoryTrends: React.FC<CategoryTrendsProps> = ({ transactions, categories, now }) => {
    const { formatAmount } = useCurrency();
    // null shows the top three categories together; a name shows that one category.
    const [picked, setPicked] = useState<string | null>(null);
    const [showAll, setShowAll] = useState(false);

    const today = useMemo(() => now ?? new Date(), [now]);
    const months = useMemo(() => recentMonths(today, 6), [today]);
    const top = useMemo(() => topCategories(transactions, months, 3), [transactions, months]);
    const pace = useMemo(() => compareWithUsual(transactions, today, 3), [transactions, today]);

    const shownCategories = picked ? [picked] : top;
    const data = useMemo(
        () => categoryTrendRows(transactions, months, shownCategories, monthLabel),
        [transactions, months, shownCategories.join('\u0000')],
    );

    const getCategoryColor = (catName: string) => {
        return categories.find(c => c.name === catName)?.color || '#8884d8';
    };

    if (top.length === 0 && pace.rows.length === 0) return null;

    const rows = showAll ? pace.rows : pace.rows.slice(0, ROWS_SHOWN);

    return (
        <div className="bg-gray-800 p-4 rounded-xl border border-gray-700 mb-6">
            <div className="flex items-center justify-between mb-4 gap-2">
                <h3 className="text-white font-semibold">
                    {picked ? `${picked} (6 Months)` : 'Category Trends (6 Months)'}
                </h3>
                {picked && (
                    <button
                        type="button"
                        onClick={() => setPicked(null)}
                        className="text-blue-400 text-xs font-medium shrink-0"
                    >
                        Show top 3
                    </button>
                )}
            </div>
            <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data}>
                        <XAxis dataKey="month" stroke="#6b7280" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis hide />
                        <Tooltip
                            formatter={(value) => formatAmount(Number(value))}
                            contentStyle={{ backgroundColor: '#1f2937', border: 'none', borderRadius: '8px', color: '#fff' }}
                        />
                        <Legend />
                        {shownCategories.map((key) => (
                            <Line
                                key={key}
                                type="monotone"
                                dataKey={key}
                                stroke={getCategoryColor(key)}
                                strokeWidth={3}
                                dot={{ r: 3 }}
                            />
                        ))}
                    </LineChart>
                </ResponsiveContainer>
            </div>

            {pace.rows.length > 0 && (
                <div className="mt-4 border-t border-gray-700 pt-4">
                    <h4 className="text-white text-sm font-semibold">This month vs your usual month</h4>
                    <p className="text-xs text-gray-500 mb-3">
                        {pace.monthsCompared > 0
                            ? `Usual = average of the last ${pace.monthsCompared} month${pace.monthsCompared === 1 ? '' : 's'} with spending. ${Math.round(pace.monthFraction * 100)}% of this month has gone.`
                            : 'No earlier months to compare with yet.'}
                    </p>
                    <ul className="space-y-2">
                        {rows.map((row) => (
                            <li key={row.category}>
                                <button
                                    type="button"
                                    onClick={() => setPicked(row.category)}
                                    aria-label={`Show ${row.category} trend`}
                                    className={`w-full text-left p-2 rounded-lg ${picked === row.category ? 'bg-gray-700' : 'bg-gray-900/50 hover:bg-gray-700/60'}`}
                                >
                                    <div className="flex justify-between items-baseline gap-2">
                                        <span className="text-sm text-white truncate">{row.category}</span>
                                        <span className="text-sm text-white font-medium shrink-0">
                                            {formatAmount(row.thisMonth)}
                                            {row.usual > 0 && (
                                                <span className="text-xs text-gray-500 font-normal">
                                                    {' '}/ usual {formatAmount(row.usual)}
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                    <p className={`text-xs mt-0.5 ${statusColor[row.status]}`}>
                                        {describePace(row, formatAmount)}
                                    </p>
                                </button>
                            </li>
                        ))}
                    </ul>
                    {pace.rows.length > ROWS_SHOWN && (
                        <button
                            type="button"
                            onClick={() => setShowAll(!showAll)}
                            className="mt-2 text-blue-400 text-xs font-medium"
                        >
                            {showAll ? 'Show fewer' : `Show all ${pace.rows.length} categories`}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default CategoryTrends;
