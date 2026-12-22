import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import type { SplitExpense } from '../types';
import { SplitStorageService } from '../services/splitStorageService';
import { HapticService } from '../services/hapticService';
import { shareText } from '../services/shareService';
import { formatSettleUpSummary, settleUpLines, settleUpWith, type SettleUpLine } from '../utils/settleUp';

interface SettleUpPanelProps {
    splits: SplitExpense[];
    /** Called after shares were marked paid, to reload the page. */
    onChanged: () => void;
    /** How amounts are written; the Split Bills page passes its own. */
    formatAmount?: (amount: number) => string;
}

const rupees = (amount: number) => `₹${amount.toLocaleString()}`;

const SettleUpPanel: React.FC<SettleUpPanelProps> = ({ splits, onChanged, formatAmount = rupees }) => {
    const lines = useMemo(() => settleUpLines(splits), [splits]);
    const [busy, setBusy] = useState<string | null>(null);

    if (lines.length === 0) return null;

    const describe = (line: SettleUpLine) =>
        line.net > 0
            ? `pays you ${formatAmount(line.net)}`
            : line.net < 0
              ? `you pay ${formatAmount(-line.net)}`
              : 'evens out';

    const handleSettle = async (line: SettleUpLine) => {
        const shares = `${line.shares} unpaid share${line.shares === 1 ? '' : 's'}`;
        const total =
            line.net > 0
                ? `${line.name} owes you ${formatAmount(line.net)} in all`
                : line.net < 0
                  ? `you owe ${line.name} ${formatAmount(-line.net)} in all`
                  : 'it evens out';
        if (!window.confirm(`Settle up with ${line.name}? ${total[0].toUpperCase()}${total.slice(1)}. This marks ${shares} as paid.`)) return;
        setBusy(line.name);
        try {
            for (const split of settleUpWith(splits, line.name)) {
                await SplitStorageService.updateSplitExpense(split);
            }
            await SplitStorageService.updateFriendBalances();
            HapticService.success();
            toast.success(`Settled up with ${line.name}.`);
            onChanged();
        } catch {
            toast.error('Could not save. Nothing may have changed; try again.');
            onChanged();
        } finally {
            setBusy(null);
        }
    };

    const handleShare = async () => {
        HapticService.light();
        const outcome = await shareText(formatSettleUpSummary(lines, formatAmount), 'Settle-up');
        if (outcome === 'copied') toast.success('Settle-up copied. Paste it in a chat.');
        if (outcome === 'failed') toast.error('Could not open sharing on this device.');
    };

    return (
        <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
            <div className="flex justify-between items-center mb-3">
                <h3 className="text-white font-semibold">Settle up</h3>
                <button
                    type="button"
                    onClick={handleShare}
                    className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-white text-xs rounded-lg"
                >
                    Share summary
                </button>
            </div>
            <p className="text-xs text-gray-500 mb-3">
                Every unpaid share across your splits, added up per person.
            </p>
            <ul className="space-y-2">
                {lines.map((line) => (
                    <li key={line.name} className="flex justify-between items-center gap-2 text-sm bg-gray-900/50 p-2 rounded-lg">
                        <div className="min-w-0">
                            <p className="text-white truncate">{line.name}</p>
                            <p className={`text-xs ${line.net > 0 ? 'text-green-400' : line.net < 0 ? 'text-orange-400' : 'text-gray-400'}`}>
                                {describe(line)} · {line.shares} share{line.shares === 1 ? '' : 's'}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => handleSettle(line)}
                            disabled={busy !== null}
                            aria-label={`Settle up with ${line.name}`}
                            className="px-3 py-1 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white text-xs rounded-lg shrink-0"
                        >
                            {busy === line.name ? 'Saving…' : 'Settle up'}
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default SettleUpPanel;
