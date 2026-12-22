import React, { useEffect, useState } from 'react';
import { Account } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { motion } from 'framer-motion';

interface TransferModalProps {
    isOpen: boolean;
    accounts: Account[];
    onClose: () => void;
    /** Move the money. Throw an Error with a message to show it in the form. */
    onTransfer: (sourceId: string, destId: string, amount: number) => Promise<void>;
}

export const TransferModal: React.FC<TransferModalProps> = ({
    isOpen,
    accounts,
    onClose,
    onTransfer
}) => {
    const { currencySymbol, formatExactAmount } = useCurrency();
    const [sourceId, setSourceId] = useState('');
    const [destId, setDestId] = useState('');
    const [amount, setAmount] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    // Start from the first two accounts each time the form opens.
    useEffect(() => {
        if (isOpen) {
            setSourceId(accounts[0]?.id ?? '');
            setDestId(accounts[1]?.id ?? '');
            setAmount('');
            setError(null);
        }
    }, [isOpen]);

    const changeSource = (id: string) => {
        setSourceId(id);
        // Never leave both sides on the same account.
        if (id === destId) {
            setDestId(accounts.find(a => a.id !== id)?.id ?? '');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        const value = Number(amount);
        if (!amount.trim() || !Number.isFinite(value) || Math.round(value * 100) <= 0) {
            setError(`Enter an amount of at least ${formatExactAmount(0.01)}.`);
            return;
        }
        if (!sourceId || !destId || sourceId === destId) {
            setError('Pick two different accounts.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await onTransfer(sourceId, destId, value);
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Transfer failed. Try again.');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-gray-800 rounded-2xl w-full max-w-sm p-6 border border-gray-700 shadow-2xl"
            >
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-bold text-white">Transfer Funds</h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-white">✕</button>
                </div>

                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                    {/* From Account */}
                    <div>
                        <label htmlFor="transfer-from" className="block text-xs text-gray-400 mb-1">From</label>
                        <select
                            id="transfer-from"
                            value={sourceId}
                            onChange={(e) => changeSource(e.target.value)}
                            className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white focus:border-blue-500 outline-none"
                        >
                            {accounts.map(acc => (
                                <option key={acc.id} value={acc.id}>
                                    {acc.icon} {acc.name} ({formatExactAmount(acc.balance)})
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Arrow Icon */}
                    <div className="flex justify-center -my-2 relative z-10">
                        <div className="bg-gray-700 rounded-full p-1 border-4 border-gray-800">
                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-400"><line x1="12" y1="5" x2="12" y2="19"></line><polyline points="19 12 12 19 5 12"></polyline></svg>
                        </div>
                    </div>

                    {/* To Account */}
                    <div>
                        <label htmlFor="transfer-to" className="block text-xs text-gray-400 mb-1">To</label>
                        <select
                            id="transfer-to"
                            value={destId}
                            onChange={(e) => setDestId(e.target.value)}
                            className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white focus:border-blue-500 outline-none"
                        >
                            {accounts.map(acc => (
                                <option key={acc.id} value={acc.id} disabled={acc.id === sourceId}>
                                    {acc.icon} {acc.name} ({formatExactAmount(acc.balance)})
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Amount */}
                    <div>
                        <label htmlFor="transfer-amount" className="block text-xs text-gray-400 mb-1">Amount</label>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">{currencySymbol}</span>
                            <input
                                id="transfer-amount"
                                type="number"
                                inputMode="decimal"
                                min="0.01"
                                step="0.01"
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="0.00"
                                className="w-full bg-gray-900 border border-gray-700 rounded-xl py-3 pl-8 pr-4 text-white font-bold text-lg focus:border-blue-500 outline-none"
                            />
                        </div>
                    </div>

                    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

                    <button
                        type="submit"
                        disabled={saving}
                        className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 text-white rounded-xl font-bold mt-2"
                    >
                        Transfer Now
                    </button>
                </form>
            </motion.div>
        </div>
    );
};
