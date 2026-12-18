import { writeBackupValue } from './backupStorage';
import { LOCAL_BACKUP_KEYS } from './localBackupExport';

type BackupKey = (typeof LOCAL_BACKUP_KEYS)[number];

const ARRAY_KEYS: readonly BackupKey[] = [
  'transactions',
  'categories',
  'goals',
  'wishlist',
  'subscriptions',
  'accounts',
  'splitExpenses',
  'friends',
];
const SCALAR_KEYS: readonly BackupKey[] = ['hourly_wage', 'default_cooldown'];

export type ParsedLocalBackup = {
  exportedAt: string | null;
  /** Only the keys present in the file with a usable value. */
  data: Partial<Record<BackupKey, unknown>>;
  transactionCount: number;
};

export type ParseResult =
  | { ok: true; backup: ParsedLocalBackup; error?: undefined }
  | { ok: false; error: string; backup?: undefined };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Fields every entry of a list must have as text, so the app can load it after restore. */
const REQUIRED_TEXT_FIELDS: Partial<Record<BackupKey, readonly string[]>> = {
  categories: ['id', 'name'],
  goals: ['id', 'name'],
  wishlist: ['id', 'name'],
  subscriptions: ['id', 'merchant'],
  accounts: ['id', 'name'],
  splitExpenses: ['id'],
  friends: ['id', 'name'],
};

const LIST_LABELS: Partial<Record<BackupKey, string>> = {
  categories: 'Category',
  goals: 'Goal',
  wishlist: 'Wishlist item',
  subscriptions: 'Subscription',
  accounts: 'Account',
  splitExpenses: 'Split',
  friends: 'Friend',
};

const looksLikeTransaction = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.amount === 'number' &&
  Number.isFinite(value.amount) &&
  (value.type === 'debit' || value.type === 'credit') &&
  typeof value.date === 'string' &&
  !Number.isNaN(new Date(value.date).getTime());

/**
 * Read a file made by "Download local backup" and check it before anything is written.
 * Keys that are missing or null in the file are left out, so restoring never wipes them.
 */
export function parseLocalBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!isRecord(raw) || !isRecord(raw.data)) {
    return { ok: false, error: 'This file is not a Jarvis backup.' };
  }

  const source = raw.data;
  const data: Partial<Record<BackupKey, unknown>> = {};

  for (const key of ARRAY_KEYS) {
    const value = source[key];
    if (value === undefined || value === null) continue;
    if (!Array.isArray(value)) {
      return { ok: false, error: `The backup's ${key} is not a list.` };
    }
    data[key] = value;
  }

  for (const key of SCALAR_KEYS) {
    const value = source[key];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value !== 'string' && typeof value !== 'number') {
      return { ok: false, error: `The backup's ${key} is not a number.` };
    }
    data[key] = String(value);
  }

  for (const [key, fields] of Object.entries(REQUIRED_TEXT_FIELDS) as [BackupKey, string[]][]) {
    const list = data[key] as unknown[] | undefined;
    if (!list) continue;
    const bad = list.findIndex(
      (entry) => !isRecord(entry) || fields.some((field) => typeof entry[field] !== 'string')
    );
    if (bad !== -1) {
      return {
        ok: false,
        error: `${LIST_LABELS[key]} ${bad + 1} in the backup is missing its ${fields.join(' or ')}.`,
      };
    }
  }

  const transactions = (data.transactions as unknown[] | undefined) ?? [];
  const badIndex = transactions.findIndex((tx) => !looksLikeTransaction(tx));
  if (badIndex !== -1) {
    return {
      ok: false,
      error: `Transaction ${badIndex + 1} in the backup is missing an id, amount, type or date.`,
    };
  }

  if (Object.keys(data).length === 0) {
    return { ok: false, error: 'This backup has no data to restore.' };
  }

  const exportedAt =
    typeof raw.exportedAt === 'string' && !Number.isNaN(new Date(raw.exportedAt).getTime())
      ? raw.exportedAt
      : null;

  return { ok: true, backup: { exportedAt, data, transactionCount: transactions.length } };
}

/** Write a checked backup into storage. Returns the keys that were written. */
export async function applyLocalBackup(
  backup: ParsedLocalBackup,
  set: (key: string, value: unknown) => Promise<void> = writeBackupValue
): Promise<BackupKey[]> {
  const written: BackupKey[] = [];
  for (const key of LOCAL_BACKUP_KEYS) {
    if (!(key in backup.data)) continue;
    await set(key, backup.data[key]);
    written.push(key);
  }
  return written;
}

/** One-line description for the overwrite confirmation. */
export function describeBackup(backup: ParsedLocalBackup): string {
  const count = backup.transactionCount;
  const txPart = `${count} transaction${count === 1 ? '' : 's'}`;
  const when = backup.exportedAt ? ` from ${backup.exportedAt.slice(0, 10)}` : '';
  return `${txPart}${when}`;
}

/** Read a picked file as text. Uses FileReader where Blob.text is missing (older Android WebViews). */
export function readFileAsText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsText(file);
  });
}
