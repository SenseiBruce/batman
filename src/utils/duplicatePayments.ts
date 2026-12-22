import { Transaction } from '../types';
import { localDay } from './localDate';

/**
 * Finding payments that are probably saved twice: the same payment added by
 * hand and then read from the bank SMS, or the same SMS imported twice
 * under slightly different names. Nothing is deleted here; the user decides.
 */

/** Words that say nothing about who was paid. */
const GENERIC = new Set([
  'upi',
  'pay',
  'paid',
  'payment',
  'payments',
  'transfer',
  'trf',
  'to',
  'from',
  'via',
  'for',
  'the',
  'and',
  'bank',
  'ltd',
  'pvt',
  'private',
  'limited',
  'india',
  'neft',
  'imps',
  'rtgs',
  'pos',
  'card',
  'debit',
  'credit',
  'txn',
  'ref',
  'unknown',
  'merchant',
  'online',
]);

const TWO_HOURS = 2 * 60 * 60 * 1000;
const TEN_MINUTES = 10 * 60 * 1000;

const words = (merchant: string): string[] =>
  merchant
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((w) => w.length >= 3 && !GENERIC.has(w) && !/^\d+$/.test(w));

/**
 * Whether two merchant names look like the same payee: the same name once
 * case, spaces and punctuation are dropped, one name inside the other
 * ("Amazon" and "AMAZON PAY INDIA"), or a shared distinctive word
 * ("Swiggy" and "UPI-SWIGGY-BLR"). Names made only of generic words
 * ("UPI", "Unknown") never match by name.
 */
export function looksLikeSameMerchant(a: string, b: string): boolean {
  const wa = words(a);
  const wb = words(b);
  if (wa.length === 0 || wb.length === 0) return false;
  const ja = wa.join('');
  const jb = wb.join('');
  if (ja === jb) return true;
  const [short, long] = ja.length <= jb.length ? [ja, jb] : [jb, ja];
  if (short.length >= 4 && long.includes(short)) return true;
  return wa.some((w) => w.length >= 4 && wb.includes(w));
}

const time = (t: Transaction): number => new Date(t.date).getTime();

/** Whether two saved transactions are probably one payment saved twice. */
export function looksLikeDuplicate(a: Transaction, b: Transaction): boolean {
  if (a.id === b.id) return false;
  if (a.type !== b.type) return false;
  if (!(a.amount > 0) || Math.abs(a.amount - b.amount) >= 0.005) return false;

  const gap = Math.abs(time(a) - time(b));
  if (Number.isNaN(gap)) return false;

  const smsA = a.rawSms?.trim();
  if (smsA && smsA === b.rawSms?.trim()) return true;

  const close = gap <= TWO_HOURS || localDay(a.date) === localDay(b.date);
  if (!close) return false;
  if (looksLikeSameMerchant(a.merchant, b.merchant)) return true;

  // Neither has a real name (e.g. both "UPI"): only when minutes apart.
  return words(a.merchant).length === 0 && words(b.merchant).length === 0 && gap <= TEN_MINUTES;
}

export interface DuplicateGroup {
  /** Stable key made from the ids, used to remember "Not a duplicate". */
  key: string;
  /** Oldest first. */
  transactions: Transaction[];
}

export const duplicateGroupKey = (transactions: Pick<Transaction, 'id'>[]): string =>
  transactions
    .map((t) => t.id)
    .sort()
    .join('|');

/**
 * Groups of transactions that look like one payment saved more than once.
 * Transactions still waiting for review are left out, and so are groups the
 * user said are not duplicates (by key).
 */
export function findDuplicateGroups(
  transactions: Transaction[],
  dismissed: ReadonlySet<string> = new Set(),
): DuplicateGroup[] {
  // Only the same type and amount can match, so compare within those buckets.
  const buckets = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (t.isPending || !(t.amount > 0)) continue;
    const key = `${t.type}|${Math.round(t.amount * 100)}`;
    const list = buckets.get(key);
    if (list) list.push(t);
    else buckets.set(key, [t]);
  }

  const groups: DuplicateGroup[] = [];
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => time(a) - time(b));
    const used = new Set<string>();
    for (let i = 0; i < list.length; i += 1) {
      const first = list[i];
      if (used.has(first.id)) continue;
      const group = [first];
      for (let j = i + 1; j < list.length; j += 1) {
        const other = list[j];
        if (!used.has(other.id) && looksLikeDuplicate(first, other)) group.push(other);
      }
      if (group.length < 2) continue;
      group.forEach((t) => used.add(t.id));
      const key = duplicateGroupKey(group);
      if (!dismissed.has(key)) groups.push({ key, transactions: group });
    }
  }

  // Newest first, like the transaction list.
  return groups.sort((a, b) => time(b.transactions[0]) - time(a.transactions[0]));
}

const STORAGE_KEY = 'jarvis_not_duplicates';

/** Groups the user said are separate payments. */
export function loadDismissedDuplicates(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Remember that a group is not a duplicate, so it isn't shown again. */
export function dismissDuplicateGroup(key: string): Set<string> {
  const next = loadDismissedDuplicates();
  next.add(key);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    // Ignore quota / private-mode failures; it just shows again next time.
  }
  return next;
}
