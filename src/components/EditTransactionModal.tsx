import React, { useEffect, useState } from 'react';
import { Category, Transaction } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { localDay } from '../utils/localDate';
import { NOTE_MAX_LENGTH } from '../utils/manualTransaction';
import {
  TransactionEditEntry,
  applyTransactionEdit,
  entryFromTransaction,
} from '../utils/transactionEdit';

interface EditTransactionModalProps {
  /** The transaction to edit; nothing is shown while this is null. */
  transaction: Transaction | null;
  categories: Category[];
  onClose: () => void;
  /** Called with the edited transaction, only when something changed. */
  onSave: (tx: Transaction) => void;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  transaction,
  categories,
  onClose,
  onSave,
}) => {
  const { currencySymbol } = useCurrency();
  const [entry, setEntry] = useState<TransactionEditEntry | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Start from the saved values each time a transaction is opened.
  useEffect(() => {
    setEntry(transaction ? entryFromTransaction(transaction) : null);
    setError(null);
  }, [transaction]);

  if (!transaction || !entry) return null;

  const set = (patch: Partial<TransactionEditEntry>) => {
    setEntry({ ...entry, ...patch });
    setError(null);
  };

  // A category that was renamed or removed still shows, so saving keeps it.
  const categoryNames = categories.map((c) => c.name);
  const options = categoryNames.includes(transaction.category)
    ? categories
    : [
        { id: '__current', name: transaction.category, icon: '💰' } as Category,
        ...categories,
      ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = applyTransactionEdit(transaction, entry);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    if (result.changed) onSave(result.transaction);
    onClose();
  };

  const isIncome = entry.type === 'credit';

  return (
    <div
      className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-tx-title"
        className="bg-gray-800 rounded-2xl w-full max-w-sm p-6 border border-gray-700 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h2 id="edit-tx-title" className="text-xl font-bold text-white">
            Edit transaction
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="bg-gray-900 p-1 rounded-lg flex" role="group" aria-label="Transaction type">
            <button
              type="button"
              aria-pressed={!isIncome}
              onClick={() => set({ type: 'debit' })}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${!isIncome ? 'bg-red-500/20 text-red-300' : 'text-gray-400'}`}
            >
              Expense
            </button>
            <button
              type="button"
              aria-pressed={isIncome}
              onClick={() => set({ type: 'credit' })}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${isIncome ? 'bg-green-500/20 text-green-300' : 'text-gray-400'}`}
            >
              Income
            </button>
          </div>

          <div>
            <label htmlFor="edit-amount" className="block text-sm text-gray-400 mb-1">
              Amount
            </label>
            <div className="relative">
              <span className="absolute left-4 top-3.5 text-gray-500">{currencySymbol}</span>
              <input
                id="edit-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                value={entry.amount}
                onChange={(e) => set({ amount: e.target.value })}
                className="w-full bg-gray-900 border border-gray-700 rounded-xl py-3 pl-8 pr-4 text-white focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-merchant" className="block text-sm text-gray-400 mb-1">
              {isIncome ? 'Source / Description' : 'Merchant / Description'}
            </label>
            <input
              id="edit-merchant"
              type="text"
              value={entry.merchant}
              onChange={(e) => set({ merchant: e.target.value })}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="edit-date" className="block text-sm text-gray-400 mb-1">
              Date
            </label>
            <input
              id="edit-date"
              type="date"
              max={localDay(new Date())}
              value={entry.day}
              onChange={(e) => set({ day: e.target.value })}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500 [color-scheme:dark]"
            />
          </div>

          <div>
            <label htmlFor="edit-category" className="block text-sm text-gray-400 mb-1">
              Category
            </label>
            <select
              id="edit-category"
              value={entry.category}
              onChange={(e) => set({ category: e.target.value })}
              className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500 appearance-none"
            >
              {options.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="edit-note" className="block text-sm text-gray-400 mb-1">
              Note (optional)
            </label>
            <input
              id="edit-note"
              type="text"
              maxLength={NOTE_MAX_LENGTH}
              value={entry.note ?? ''}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="e.g. Team lunch, split later"
              className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500"
            />
          </div>

          <label className="flex items-start gap-3 bg-gray-900 rounded-xl p-3 cursor-pointer">
            <input
              type="checkbox"
              checked={entry.notCounted}
              onChange={(e) => set({ notCounted: e.target.checked })}
              aria-describedby="edit-not-counted-hint"
              className="mt-1 h-4 w-4 accent-blue-500"
            />
            <span>
              <span className="block text-sm text-white">Not spending or income</span>
              <span id="edit-not-counted-hint" className="block text-xs text-gray-400">
                Money moved between your own accounts, or a credit card bill. It stays in
                the list but is left out of totals, budgets and charts.
              </span>
            </span>
          </label>

          {transaction.rawSms && (
            <details className="text-xs text-gray-400">
              <summary className="cursor-pointer">Bank SMS</summary>
              <p className="mt-2 whitespace-pre-wrap break-words bg-gray-900 rounded-lg p-3">
                {transaction.rawSms}
              </p>
            </details>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-gray-700 hover:bg-gray-600 text-white rounded-xl font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
