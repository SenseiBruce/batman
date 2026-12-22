import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { parseSms, generateId } from '../utils/parser';
import { parseSmsToTransaction } from '../services/smsService';
import { NOTE_MAX_LENGTH, buildManualTransaction } from '../utils/manualTransaction';
import { localDay } from '../utils/localDate';
import { dedupeTransactions } from '../utils/transactionDedup';
import { Transaction, Category, TransactionType } from '../types';

import { DEFAULT_CATEGORIES } from '../constants';
import { useCurrency } from '../contexts/CurrencyContext';
import { QuickPicks } from '../components/QuickPicks';
import { QuickPick } from '../utils/quickPicks';

interface AddTransactionProps {
  onAdd: (t: Transaction) => void;
  categories: Category[];
  /** Saved transactions, so a pasted SMS that is already there is not added twice. */
  transactions?: Transaction[];
}

const AddTransaction: React.FC<AddTransactionProps> = ({ onAdd, categories, transactions = [] }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { currencySymbol, formatExactAmount } = useCurrency();
  const state = location.state as { initialAmount?: number, initialMerchant?: string, initialCategory?: string } | null;

  const [mode, setMode] = useState<'manual' | 'sms'>(state ? 'manual' : 'sms');
  const [smsText, setSmsText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Manual State
  const today = localDay(new Date());
  const [amount, setAmount] = useState(state?.initialAmount?.toString() || '');
  const [merchant, setMerchant] = useState(state?.initialMerchant || '');
  const [category, setCategory] = useState(
    state?.initialCategory || categories[0]?.name || DEFAULT_CATEGORIES[0].name
  );
  const [type, setType] = useState<TransactionType>('debit');
  const [day, setDay] = useState(today);
  const [note, setNote] = useState('');

  const switchMode = (next: 'manual' | 'sms') => {
    setMode(next);
    setError(null);
  };

  const handleSmsParse = async () => {
    if (!smsText.trim() || parsing) return;
    setParsing(true);
    setError(null);

    try {
      // The full SMS parser reads lakh amounts, payees and the date in the message.
      const parsed = await parseSmsToTransaction(smsText, new Date().toISOString(), '');
      if (parsed) {
        const alreadySaved =
          transactions.some(t => t.id === parsed.id) ||
          dedupeTransactions(transactions, [parsed]).skipped > 0;
        if (alreadySaved) {
          setError('This SMS is already in your transactions.');
          return;
        }
        onAdd({ ...parsed, isPending: false });
        navigate('/');
        return;
      }

      // Not a bank alert the parser knows: fall back to the simple reader.
      const simple = parseSms(smsText);
      if (simple && simple.amount) {
        onAdd({
          id: generateId(),
          amount: simple.amount,
          merchant: simple.merchant || 'Unknown',
          type: simple.type || 'debit',
          category: simple.category || 'Other',
          date: new Date().toISOString(),
          isManual: false,
          rawSms: smsText,
        });
        navigate('/');
        return;
      }

      setError('Could not read an amount from this text. Try manual entry.');
    } catch {
      setError('Could not read this SMS. Try manual entry.');
    } finally {
      setParsing(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = buildManualTransaction(
      { amount, merchant, category, type, day, note },
      generateId()
    );
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onAdd(result.transaction);
    navigate('/');
  };

  // Fill the form from an entry added before; the date stays as picked.
  const applyPick = (pick: QuickPick) => {
    setType(pick.type);
    setAmount(String(pick.amount));
    setMerchant(pick.merchant);
    if (categories.some(c => c.name === pick.category)) setCategory(pick.category);
    setError(null);
  };

  const sampleSms = "Rs 450 debited from A/c XX1234 at SWIGGY on 23-Nov-25. Avl Bal Rs 12000";

  return (
    <div className="pb-24 pt-6 px-4 max-w-md mx-auto min-h-screen">
      <header className="mb-6 flex items-center gap-2">
        <button onClick={() => navigate(-1)} className="text-gray-400 hover:text-white">
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <h1 className="text-2xl font-bold text-white">Add Transaction</h1>
      </header>

      {/* Toggle */}
      <div className="bg-gray-800 p-1 rounded-lg flex mb-6">
        <button
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${mode === 'sms' ? 'bg-gray-700 text-white' : 'text-gray-400'}`}
          onClick={() => switchMode('sms')}
        >
          Parse SMS
        </button>
        <button
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${mode === 'manual' ? 'bg-gray-700 text-white' : 'text-gray-400'}`}
          onClick={() => switchMode('manual')}
        >
          Manual Entry
        </button>
      </div>

      {mode === 'sms' ? (
        <div className="space-y-4">
          <div className="bg-blue-900/20 border border-blue-800 p-4 rounded-xl text-sm text-blue-200">
            <p className="mb-2 font-bold">Privacy Note:</p>
            <p>Transactions are processed locally in your browser. No SMS data is sent to any server.</p>
          </div>

          <textarea
            className="w-full h-40 bg-gray-800 border border-gray-700 rounded-xl p-4 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none"
            placeholder="Paste a bank transaction SMS here..."
            value={smsText}
            onChange={(e) => setSmsText(e.target.value)}
            aria-label="Bank SMS text"
          />

          <button
            onClick={() => setSmsText(sampleSms)}
            className="text-xs text-blue-400 hover:underline"
          >
            Use sample SMS
          </button>

          <button
            onClick={handleSmsParse}
            disabled={!smsText.trim() || parsing}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-gray-700 disabled:text-gray-500 text-white font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2"
          >
            <span>{parsing ? 'Reading…' : 'Parse & Add'}</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" x2="12" y1="3" y2="15" /></svg>
          </button>

          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        </div>
      ) : (
        <form onSubmit={handleManualSubmit} noValidate className="space-y-4">
          <QuickPicks
            transactions={transactions}
            today={today}
            formatAmount={formatExactAmount}
            onPick={applyPick}
          />

          <div className="bg-gray-800 p-1 rounded-lg flex" role="group" aria-label="Transaction type">
            <button
              type="button"
              aria-pressed={type === 'debit'}
              onClick={() => setType('debit')}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${type === 'debit' ? 'bg-red-500/20 text-red-300' : 'text-gray-400'}`}
            >
              Expense
            </button>
            <button
              type="button"
              aria-pressed={type === 'credit'}
              onClick={() => setType('credit')}
              className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${type === 'credit' ? 'bg-green-500/20 text-green-300' : 'text-gray-400'}`}
            >
              Income
            </button>
          </div>

          <div>
            <label htmlFor="add-amount" className="block text-sm text-gray-400 mb-1">Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-3.5 text-gray-500">{currencySymbol}</span>
              <input
                id="add-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={e => setAmount(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded-xl py-3 pl-8 pr-4 text-white focus:outline-none focus:border-blue-500"
                placeholder="0.00"
              />
            </div>
          </div>

          <div>
            <label htmlFor="add-merchant" className="block text-sm text-gray-400 mb-1">
              {type === 'credit' ? 'Source / Description' : 'Merchant / Description'}
            </label>
            <input
              id="add-merchant"
              type="text"
              required
              value={merchant}
              onChange={e => setMerchant(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500"
              placeholder={type === 'credit' ? 'e.g. Salary, Refund' : 'e.g. Starbucks, Uber'}
            />
          </div>

          <div>
            <label htmlFor="add-date" className="block text-sm text-gray-400 mb-1">Date</label>
            <input
              id="add-date"
              type="date"
              required
              max={today}
              value={day}
              onChange={e => setDay(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500 [color-scheme:dark]"
            />
          </div>

          <div>
            <label htmlFor="add-category" className="block text-sm text-gray-400 mb-1">Category</label>
            <select
              id="add-category"
              value={category}
              onChange={e => setCategory(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500 appearance-none"
            >
              {categories.map(c => (
                <option key={c.id} value={c.name}>{c.icon} {c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="add-note" className="block text-sm text-gray-400 mb-1">Note (optional)</label>
            <input
              id="add-note"
              type="text"
              maxLength={NOTE_MAX_LENGTH}
              value={note}
              onChange={e => setNote(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:outline-none focus:border-blue-500"
              placeholder="e.g. Birthday gift"
            />
          </div>

          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            className="w-full mt-4 bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-xl transition-all"
          >
            Save Transaction
          </button>
        </form>
      )}
    </div>
  );
};

export default AddTransaction;