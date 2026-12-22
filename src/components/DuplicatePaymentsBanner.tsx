import React, { useMemo, useState } from 'react';
import { Transaction } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { ConfirmDialog } from './ConfirmDialog';
import {
  dismissDuplicateGroup,
  findDuplicateGroups,
  loadDismissedDuplicates,
} from '../utils/duplicatePayments';

interface DuplicatePaymentsBannerProps {
  transactions: Transaction[];
  onDelete: (id: string) => void;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}(?:T00:00(?::00(?:\.000)?)?Z)?$/;

const when = (t: Transaction): string => {
  if (DATE_ONLY.test(t.date)) {
    return new Date(`${t.date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }
  return new Date(t.date).toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const source = (t: Transaction): string => (t.rawSms ? 'From SMS' : t.isManual ? 'Added by hand' : 'Imported');

/**
 * A note above the transaction list when some payments look saved twice
 * (same amount and payee, close together). Review shows them side by side:
 * delete the extra copy, or say they are separate payments.
 */
export const DuplicatePaymentsBanner: React.FC<DuplicatePaymentsBannerProps> = ({ transactions, onDelete }) => {
  const { formatAmount } = useCurrency();
  const [dismissed, setDismissed] = useState(loadDismissedDuplicates);
  const [open, setOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);

  const groups = useMemo(() => findDuplicateGroups(transactions, dismissed), [transactions, dismissed]);
  if (groups.length === 0) return null;

  const count = groups.length;
  const headline =
    count === 1 ? '1 payment may be saved twice' : `${count} payments may be saved twice`;

  return (
    <div
      className="mb-4 p-4 bg-amber-900/20 border border-amber-700/50 rounded-xl"
      data-testid="duplicate-payments"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-amber-200 font-medium text-sm">{headline}</p>
          <p className="text-amber-200/70 text-xs">Same amount and payee, close together. Totals count each copy.</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-amber-700/40 text-amber-100 hover:bg-amber-700/60 shrink-0"
          aria-expanded={open}
        >
          {open ? 'Hide' : 'Review'}
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-3">
          {groups.map((group) => (
            <div key={group.key} className="bg-gray-900/60 rounded-lg p-3" data-testid="duplicate-group">
              <ul className="space-y-2">
                {group.transactions.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="text-white truncate">{t.merchant}</p>
                      <p className="text-gray-400 text-xs">
                        {when(t)} · {source(t)} · {t.category}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={t.type === 'credit' ? 'text-green-400' : 'text-white'}>
                        {formatAmount(t.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setToDelete(t)}
                        className="px-2 py-1 text-xs rounded-md bg-red-900/40 text-red-300 hover:bg-red-900/60"
                        aria-label={`Delete ${t.merchant}, ${when(t)}, ${source(t)}`}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setDismissed(dismissDuplicateGroup(group.key))}
                className="mt-2 text-xs text-gray-400 hover:text-white underline"
              >
                Not a duplicate, keep all
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={toDelete !== null}
        title="Delete this copy?"
        message={
          toDelete
            ? `Delete ${toDelete.merchant} ${formatAmount(toDelete.amount)} (${when(toDelete)}, ${source(
                toDelete,
              ).toLowerCase()})? The other copy stays. This can't be undone.`
            : ''
        }
        confirmText="Delete"
        confirmVariant="danger"
        onConfirm={() => {
          if (toDelete) onDelete(toDelete.id);
          setToDelete(null);
        }}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
};
