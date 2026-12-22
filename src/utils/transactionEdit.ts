import { Transaction } from '../types';
import { ManualEntry, buildManualTransaction } from './manualTransaction';
import { localDay } from './localDate';

/** What the Edit Transaction form holds, as typed: Add Transaction's fields plus one switch. */
export interface TransactionEditEntry extends ManualEntry {
  /** Not spending or income: a move between own accounts or a card bill. */
  notCounted: boolean;
  // `note` (from ManualEntry): the note as typed; blank or missing removes it.
}

export type TransactionEditResult =
  | { ok: true; transaction: Transaction; changed: boolean; error?: undefined }
  | { ok: false; error: string; transaction?: undefined; changed?: undefined };

// Stored with no time of day (see localDay): a bare day or exactly UTC midnight.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}(?:T00:00(?::00(?:\.000)?)?Z)?$/;

/** The form's starting values for a saved transaction. */
export function entryFromTransaction(tx: Transaction): TransactionEditEntry {
  return {
    amount: String(tx.amount),
    merchant: tx.merchant,
    category: tx.category,
    type: tx.type,
    day: localDay(tx.date),
    notCounted: tx.isTransfer === true,
    note: tx.note ?? '',
  };
}

/**
 * Move a stored date to another day. A date with no time stays without one;
 * a real time keeps its time of day on the new day, but never ends up later
 * than now.
 */
function moveToDay(date: string, day: string, now: Date): string {
  if (DATE_ONLY.test(date)) return `${day}T00:00:00.000Z`;
  const original = new Date(date);
  if (Number.isNaN(original.getTime())) return `${day}T00:00:00.000Z`;
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const moved = new Date(
    year,
    month - 1,
    dayOfMonth,
    original.getHours(),
    original.getMinutes(),
    original.getSeconds(),
    original.getMilliseconds()
  );
  return (moved > now ? now : moved).toISOString();
}

/**
 * Check an edited transaction with the same rules as Add Transaction and apply it.
 * Everything the form does not show (id, SMS text, account, pending flag) is kept,
 * and so is the stored date when the day was not changed.
 */
export function applyTransactionEdit(
  original: Transaction,
  entry: TransactionEditEntry,
  now: Date = new Date()
): TransactionEditResult {
  const originalDay = localDay(original.date);
  const dayChanged = entry.day !== originalDay;

  // An unchanged day is not checked again, so a transaction the bank dated
  // oddly can still have its amount or category fixed.
  const checked = buildManualTransaction(
    dayChanged ? entry : { ...entry, day: localDay(now) },
    original.id,
    now
  );
  if (!checked.ok) return { ok: false, error: checked.error };

  const { amount, merchant, type, category } = checked.transaction;
  const updated: Transaction = {
    ...original,
    amount,
    merchant,
    type,
    category,
    date: dayChanged ? moveToDay(original.date, entry.day, now) : original.date,
  };
  if (entry.notCounted) {
    updated.isTransfer = true;
  } else {
    delete updated.isTransfer;
  }
  if (checked.transaction.note) {
    updated.note = checked.transaction.note;
  } else {
    delete updated.note;
  }

  const changed =
    updated.amount !== original.amount ||
    updated.merchant !== original.merchant ||
    updated.type !== original.type ||
    updated.category !== original.category ||
    updated.date !== original.date ||
    (updated.isTransfer === true) !== (original.isTransfer === true) ||
    (updated.note ?? '') !== (original.note ?? '');

  return { ok: true, transaction: changed ? updated : original, changed };
}
