import { describe, expect, it, vi } from 'vitest';
import {
  applyLocalBackup,
  describeBackup,
  parseLocalBackup,
  readFileAsText,
} from './localBackupImport';

const tx = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  amount: 250,
  type: 'debit',
  category: 'Food',
  merchant: 'Corner Cafe',
  date: '2026-08-20T10:00:00.000Z',
  isManual: false,
  ...extra,
});

const backupText = (data: Record<string, unknown>, exportedAt = '2026-08-24T09:00:00.000Z') =>
  JSON.stringify({ exportedAt, data });

describe('parseLocalBackup', () => {
  it('accepts a file written by Download local backup', () => {
    const result = parseLocalBackup(
      backupText({
        transactions: [tx('t1'), tx('t2', { type: 'credit' })],
        categories: [{ id: 'c1', name: 'Food' }],
        goals: null,
        wishlist: [],
        hourly_wage: '500',
        default_cooldown: null,
        subscriptions: [{ id: 'sub-0', merchant: 'Streamly' }],
      })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.backup.transactionCount).toBe(2);
    expect(result.backup.exportedAt).toBe('2026-08-24T09:00:00.000Z');
    expect(Object.keys(result.backup.data).sort()).toEqual(
      ['categories', 'hourly_wage', 'subscriptions', 'transactions', 'wishlist'].sort()
    );
  });

  it('accepts accounts, split bills and friends', () => {
    const result = parseLocalBackup(
      backupText({
        accounts: [{ id: 'a1', name: 'Wallet', balance: 0 }],
        splitExpenses: [{ id: 's1', participants: [] }],
        friends: [{ id: 'f1', name: 'Asha' }],
      })
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(result.backup.data).sort()).toEqual(['accounts', 'friends', 'splitExpenses']);
  });

  it('rejects a friend without a name', () => {
    expect(parseLocalBackup(backupText({ friends: [{ id: 'f1' }] }))).toEqual({
      ok: false,
      error: 'Friend 1 in the backup is missing its id or name.',
    });
  });

  it('rejects accounts that are not a list', () => {
    expect(parseLocalBackup(backupText({ accounts: { id: 'a1' } }))).toEqual({
      ok: false,
      error: "The backup's accounts is not a list.",
    });
  });

  it('leaves out keys that are null or missing so they are not wiped', () => {
    const result = parseLocalBackup(backupText({ goals: [{ id: 'g1', name: 'Trip' }] }));
    expect(result.ok && Object.keys(result.backup.data)).toEqual(['goals']);
  });

  it('stores a numeric wage as text, the way Settings saves it', () => {
    const result = parseLocalBackup(backupText({ hourly_wage: 450 }));
    expect(result.ok && result.backup.data.hourly_wage).toBe('450');
  });

  it('rejects text that is not JSON', () => {
    expect(parseLocalBackup('not json')).toEqual({
      ok: false,
      error: 'This file is not valid JSON.',
    });
  });

  it('rejects JSON that is not a Jarvis backup', () => {
    expect(parseLocalBackup('[1,2,3]').ok).toBe(false);
    expect(parseLocalBackup('{"transactions":[]}').ok).toBe(false);
  });

  it('rejects a list field that is not a list', () => {
    const result = parseLocalBackup(backupText({ categories: 'Food' }));
    expect(result).toEqual({ ok: false, error: "The backup's categories is not a list." });
  });

  it('rejects a list entry the app could not load, such as a null category', () => {
    expect(
      parseLocalBackup(backupText({ categories: [{ id: 'c1', name: 'Food' }, null] }))
    ).toEqual({
      ok: false,
      error: 'Category 2 in the backup is missing its id or name.',
    });
    expect(parseLocalBackup(backupText({ subscriptions: [{ id: 's1' }] }))).toEqual({
      ok: false,
      error: 'Subscription 1 in the backup is missing its id or merchant.',
    });
  });

  it('names the first broken transaction', () => {
    const result = parseLocalBackup(
      backupText({ transactions: [tx('t1'), tx('t2', { amount: 'lots' })] })
    );
    expect(result).toEqual({
      ok: false,
      error: 'Transaction 2 in the backup is missing an id, amount, type or date.',
    });
  });

  it('rejects a backup with nothing to restore', () => {
    expect(parseLocalBackup(backupText({ goals: null })).ok).toBe(false);
  });

  it('ignores an unreadable export date', () => {
    const result = parseLocalBackup(backupText({ wishlist: [] }, 'yesterday'));
    expect(result.ok && result.backup.exportedAt).toBeNull();
  });
});

describe('applyLocalBackup', () => {
  it('writes only the keys present in the backup', async () => {
    const parsed = parseLocalBackup(backupText({ transactions: [tx('t1')], hourly_wage: '500' }));
    if (!parsed.ok) throw new Error(parsed.error);
    const set = vi.fn(async () => undefined);
    const written = await applyLocalBackup(parsed.backup, set);
    expect(written).toEqual(['transactions', 'hourly_wage']);
    expect(set).toHaveBeenCalledWith('transactions', [tx('t1')]);
    expect(set).toHaveBeenCalledWith('hourly_wage', '500');
    expect(set).toHaveBeenCalledTimes(2);
  });
});

describe('describeBackup', () => {
  it('gives the transaction count and export day', () => {
    expect(
      describeBackup({ exportedAt: '2026-08-24T09:00:00.000Z', data: {}, transactionCount: 1 })
    ).toBe('1 transaction from 2026-08-24');
    expect(describeBackup({ exportedAt: null, data: {}, transactionCount: 12 })).toBe(
      '12 transactions'
    );
  });
});

describe('readFileAsText', () => {
  it('reads a picked file even where Blob.text is missing', async () => {
    const file = new File(['{"data":{}}'], 'backup.json', { type: 'application/json' });
    await expect(readFileAsText(file)).resolves.toBe('{"data":{}}');
  });
});
