import { Transaction, TransactionType } from '../types';
import { localDay } from './localDate';

/** What the Add Transaction form holds, as typed. */
export interface ManualEntry {
  amount: string;
  merchant: string;
  category: string;
  type: TransactionType;
  /** YYYY-MM-DD from the date field, in the phone's own time zone. */
  day: string;
  /** Optional note, such as what the payment was for. */
  note?: string;
}

/** Longest note kept on a transaction. */
export const NOTE_MAX_LENGTH = 200;

/**
 * A note as stored: spaces and line breaks squeezed to single spaces, cut to
 * NOTE_MAX_LENGTH characters, or undefined when nothing is left.
 */
export function cleanNote(note: string | undefined): string | undefined {
  const text = (note ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return undefined;
  return Array.from(text).slice(0, NOTE_MAX_LENGTH).join('').trim();
}

export type ManualResult =
  | { ok: true; transaction: Transaction; error?: undefined }
  | { ok: false; error: string; transaction?: undefined };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar day written as YYYY-MM-DD (rejects 2026-02-30). */
function isRealDay(day: string): boolean {
  if (!DAY.test(day)) return false;
  const parsed = new Date(`${day}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

/**
 * Check a manual entry and turn it into a transaction.
 * Today keeps the current time. An earlier day is stored at UTC midnight,
 * the app's form for "a date with no time", so it stays on that day in every
 * time zone (see localDay).
 */
export function buildManualTransaction(
  entry: ManualEntry,
  id: string,
  now: Date = new Date()
): ManualResult {
  const amount = Number(entry.amount.trim().replace(/,/g, ''));
  if (!entry.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Enter an amount above zero.' };
  }

  const merchant = entry.merchant.trim();
  if (!merchant) {
    return { ok: false, error: 'Enter a merchant or description.' };
  }

  if (!isRealDay(entry.day)) {
    return { ok: false, error: 'Pick a valid date.' };
  }
  const today = localDay(now);
  if (entry.day > today) {
    return { ok: false, error: 'The date cannot be in the future.' };
  }

  const transaction: Transaction = {
    id,
    amount: Math.round(amount * 100) / 100,
    merchant,
    type: entry.type,
    category: entry.category,
    date: entry.day === today ? now.toISOString() : `${entry.day}T00:00:00.000Z`,
    isManual: true,
  };
  const note = cleanNote(entry.note);
  if (note) transaction.note = note;

  return { ok: true, transaction };
}
