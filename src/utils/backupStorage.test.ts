import { beforeEach, describe, expect, it, vi } from 'vitest';

const { secure, prefs } = vi.hoisted(() => ({
  secure: new Map<string, unknown>(),
  prefs: new Map<string, string>(),
}));

vi.mock('../services/secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(async (key: string) => (secure.has(key) ? secure.get(key) : null)),
    set: vi.fn(async (key: string, value: unknown) => {
      secure.set(key, value);
    }),
  },
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      prefs.set(key, value);
    }),
  },
}));

import { readBackupValue, writeBackupValue } from './backupStorage';

describe('backupStorage', () => {
  beforeEach(() => {
    secure.clear();
    prefs.clear();
  });

  it('reads and writes most keys in secure storage', async () => {
    await writeBackupValue('accounts', [{ id: 'a1', name: 'Wallet' }]);
    expect(secure.get('accounts')).toEqual([{ id: 'a1', name: 'Wallet' }]);
    expect(prefs.has('accounts')).toBe(false);
    await expect(readBackupValue('accounts')).resolves.toEqual([{ id: 'a1', name: 'Wallet' }]);
  });

  it('keeps split bills and friends in Preferences, where Split Bills reads them', async () => {
    await writeBackupValue('splitExpenses', [{ id: 's1' }]);
    await writeBackupValue('friends', [{ id: 'f1', name: 'Asha' }]);
    expect(JSON.parse(prefs.get('splitExpenses')!)).toEqual([{ id: 's1' }]);
    expect(JSON.parse(prefs.get('friends')!)).toEqual([{ id: 'f1', name: 'Asha' }]);
    expect(secure.size).toBe(0);
    await expect(readBackupValue('friends')).resolves.toEqual([{ id: 'f1', name: 'Asha' }]);
  });

  it('returns null for a missing or damaged plain value', async () => {
    await expect(readBackupValue('splitExpenses')).resolves.toBeNull();
    prefs.set('friends', '{not json');
    await expect(readBackupValue('friends')).resolves.toBeNull();
  });
});
