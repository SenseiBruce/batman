import React, { useMemo, useState } from 'react';
import { Category, BudgetConfig, Transaction } from '../types';
import { BudgetService } from '../services/budgetService';
import { HapticService } from '../services/hapticService';
import { motion, AnimatePresence } from 'framer-motion';
import { useCurrency } from '../contexts/CurrencyContext';
import { alertsOn, alertThreshold } from '../utils/categoryBudget';
import { budgetPeriodOf } from '../utils/budgetPeriod';
import { budgetSuggestionText, suggestBudget } from '../utils/budgetSuggestion';
import { localDay } from '../utils/localDate';

const PERIOD_LABEL = { weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' } as const;
const PER_PERIOD = { weekly: 'per week', monthly: 'per month', yearly: 'per year' } as const;
const PERIOD_HINT = {
    weekly: 'Tracked Monday to Sunday, with its own Weekly Budget card on the Dashboard.',
    monthly: 'Tracked for each calendar month.',
    yearly: 'Tracked from 1 January to 31 December.',
} as const;

interface BudgetSettingsPageProps {
    categories: Category[];
    onUpdateCategory: (category: Category) => void;
    onBack: () => void;
    /** Saved transactions, to suggest an amount from what you really spend. */
    transactions?: Transaction[];
}

const BudgetSettingsPage: React.FC<BudgetSettingsPageProps> = ({
    categories,
    onUpdateCategory,
    onBack,
    transactions = [],
}) => {
    const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
    const { formatAmount } = useCurrency();

    return (
        <div className="pb-24 pt-6 px-4 max-w-lg mx-auto min-h-screen bg-gray-900">
            {/* Header */}
            <div className="flex items-center mb-6">
                <button
                    onClick={onBack}
                    className="mr-4 p-2 bg-gray-800 rounded-xl text-gray-400 hover:text-white"
                >
                    ←
                </button>
                <h1 className="text-2xl font-bold text-white">Budget Settings</h1>
            </div>

            <div className="space-y-4">
                {categories.map(category => (
                    <motion.button
                        key={category.id}
                        onClick={() => {
                            setSelectedCategory(category);
                            HapticService.selectionChanged();
                        }}
                        whileTap={{ scale: 0.98 }}
                        className="w-full bg-gray-800 p-4 rounded-xl flex items-center justify-between"
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-2xl">{category.icon}</span>
                            <div className="text-left">
                                <p className="text-white font-medium">{category.name}</p>
                                <p className="text-gray-400 text-sm">
                                    {formatAmount(category.budget)} • {PERIOD_LABEL[budgetPeriodOf(category)]}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {category.budgetConfig?.rollover && (
                                <span className="px-2 py-1 bg-blue-600/20 text-blue-400 text-xs rounded-full">
                                    Rollover
                                </span>
                            )}
                            <span className="text-gray-500">›</span>
                        </div>
                    </motion.button>
                ))}
            </div>

            {/* Configuration Modal */}
            <AnimatePresence>
                {selectedCategory && (
                    <BudgetConfigModal
                        category={selectedCategory}
                        transactions={transactions}
                        onClose={() => setSelectedCategory(null)}
                        onSave={(updated) => {
                            onUpdateCategory(updated);
                            setSelectedCategory(null);
                        }}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};

interface BudgetConfigModalProps {
    category: Category;
    transactions: Transaction[];
    onClose: () => void;
    onSave: (category: Category) => void;
}

const BudgetConfigModal: React.FC<BudgetConfigModalProps> = ({
    category,
    transactions,
    onClose,
    onSave
}) => {
    const { currencySymbol, formatAmount } = useCurrency();
    const [budget, setBudget] = useState(category.budget.toString());
    // Start from what the category really does today, so a category that was
    // never set up here shows its real alert state and level.
    const [config, setConfig] = useState<BudgetConfig>(() => {
        const base = category.budgetConfig || BudgetService.getDefaultConfig();
        return {
            ...base,
            period: budgetPeriodOf(category),
            alerts: { enabled: alertsOn(category), threshold: alertThreshold(category) },
        };
    });

    // What this category really cost over the last finished weeks or months.
    const suggestion = useMemo(
        () => suggestBudget(category.name, transactions, config.period, localDay(new Date())),
        [category.name, transactions, config.period]
    );
    const canUseSuggestion =
        suggestion !== null && suggestion.amount > 0 && parseFloat(budget) !== suggestion.amount;

    const handleSave = () => {
        const periodChanged = config.period !== budgetPeriodOf(category);
        onSave({
            ...category,
            budget: parseFloat(budget) || 0,
            // The Dashboard's Alerts tick follows this switch.
            alertsEnabled: config.alerts.enabled,
            budgetConfig: config,
            // An amount carried over from another kind of period doesn't fit the new one.
            ...(periodChanged ? { rolloverAmount: 0 } : {}),
        });
        HapticService.success();
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50">
            <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                className="bg-gray-900 w-full max-w-lg rounded-t-3xl p-6 pb-24 max-h-[90vh] overflow-y-auto"
            >
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-bold text-white flex items-center gap-2">
                        <span>{category.icon}</span>
                        {category.name} Budget
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-white">✕</button>
                </div>

                <div className="space-y-6">
                    {/* Budget Amount */}
                    <div>
                        <label className="block text-gray-400 text-sm mb-2">
                            Budget Amount ({PER_PERIOD[config.period]})
                        </label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">{currencySymbol}</span>
                            <input
                                type="number"
                                value={budget}
                                onChange={(e) => setBudget(e.target.value)}
                                className="w-full bg-gray-800 border border-gray-700 rounded-xl py-3 pl-10 pr-4 text-white text-lg font-bold focus:border-blue-500 outline-none"
                            />
                        </div>
                        {suggestion && (
                            <div className="mt-2 flex items-center justify-between gap-3">
                                <p className="text-gray-400 text-xs">
                                    {budgetSuggestionText(suggestion, category.name, formatAmount)}
                                </p>
                                {canUseSuggestion && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setBudget(String(suggestion.amount));
                                            HapticService.selectionChanged();
                                        }}
                                        className="shrink-0 px-3 py-1.5 bg-blue-600/20 text-blue-300 hover:bg-blue-600/30 rounded-lg text-xs font-medium"
                                    >
                                        Use {formatAmount(suggestion.amount)}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Period Selection */}
                    <div>
                        <label className="block text-gray-400 text-sm mb-2">Budget Period</label>
                        <div className="flex bg-gray-800 p-1 rounded-xl">
                            {(['weekly', 'monthly', 'yearly'] as const).map((p) => (
                                <button
                                    key={p}
                                    onClick={() => setConfig({ ...config, period: p })}
                                    className={`flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${config.period === p
                                        ? 'bg-gray-700 text-white shadow-sm'
                                        : 'text-gray-400 hover:text-gray-300'
                                        }`}
                                >
                                    {p}
                                </button>
                            ))}
                        </div>
                        <p className="text-gray-500 text-xs mt-2">{PERIOD_HINT[config.period]}</p>
                    </div>

                    {/* Rollover Toggle */}
                    <div className="flex items-center justify-between bg-gray-800 p-4 rounded-xl">
                        <div>
                            <p className="text-white font-medium">Rollover Budget</p>
                            <p className="text-gray-400 text-xs mt-1">
                                Carry forward unspent amount to next period
                            </p>
                        </div>
                        <button
                            onClick={() => setConfig({ ...config, rollover: !config.rollover })}
                            className={`w-12 h-7 rounded-full transition-colors relative ${config.rollover ? 'bg-blue-600' : 'bg-gray-600'
                                }`}
                        >
                            <div
                                className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform ${config.rollover ? 'left-6' : 'left-1'
                                    }`}
                            />
                        </button>
                    </div>

                    {/* Alerts Config */}
                    <div className="bg-gray-800 p-4 rounded-xl space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-white font-medium">Spending Alerts</p>
                                <p className="text-gray-400 text-xs mt-1">
                                    Get notified at the alert threshold, at 90% and when over the {config.period === 'weekly' ? 'week' : config.period === 'yearly' ? 'year' : 'month'}'s budget
                                </p>
                            </div>
                            <button
                                onClick={() => setConfig({
                                    ...config,
                                    alerts: { ...config.alerts, enabled: !config.alerts.enabled }
                                })}
                                className={`w-12 h-7 rounded-full transition-colors relative ${config.alerts.enabled ? 'bg-blue-600' : 'bg-gray-600'
                                    }`}
                            >
                                <div
                                    className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform ${config.alerts.enabled ? 'left-6' : 'left-1'
                                        }`}
                                />
                            </button>
                        </div>

                        {config.alerts.enabled && (
                            <div>
                                <div className="flex justify-between text-sm mb-2">
                                    <span className="text-gray-400">Alert Threshold</span>
                                    <span className="text-white font-bold">{config.alerts.threshold}%</span>
                                </div>
                                <input
                                    type="range"
                                    min="50"
                                    max="100"
                                    step="5"
                                    value={config.alerts.threshold}
                                    onChange={(e) => setConfig({
                                        ...config,
                                        alerts: { ...config.alerts, threshold: parseInt(e.target.value) }
                                    })}
                                    className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-600"
                                />
                            </div>
                        )}
                    </div>

                    <button
                        onClick={handleSave}
                        className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-lg shadow-lg"
                    >
                        Save Changes
                    </button>
                </div>
            </motion.div>
        </div>
    );
};

export default BudgetSettingsPage;
