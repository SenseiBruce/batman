import { beforeEach, describe, expect, it, vi } from 'vitest';

const getIdToken = vi.fn();
const getCurrentUser = vi.fn();
const storageGet = vi.fn();
const storageSet = vi.fn();
const setDoc = vi.fn();
const getDoc = vi.fn();

vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: { getIdToken: (...args: unknown[]) => getIdToken(...args) },
}));

vi.mock('../config/firebase', () => ({
  db: {},
  auth: { currentUser: { uid: 'user-1' } },
}));

vi.mock('firebase/firestore', () => ({
  doc: (...segments: unknown[]) => segments.slice(1).join('/'),
  setDoc: (...args: unknown[]) => setDoc(...args),
  getDoc: (...args: unknown[]) => getDoc(...args),
  Timestamp: { now: () => ({ seconds: 1, nanoseconds: 0 }) },
}));

vi.mock('./secureStorageService', () => ({
  SecureStorageService: {
    get: (...args: unknown[]) => storageGet(...args),
    set: (...args: unknown[]) => storageSet(...args),
  },
}));

const { prefs } = vi.hoisted(() => ({ prefs: new Map<string, string>() }));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      prefs.set(key, value);
    },
  },
}));

vi.mock('./cloudAuthService', () => ({
  CloudAuthService: {
    getCurrentUser: (...args: unknown[]) => getCurrentUser(...args),
  },
}));

import { SyncService } from './syncService';

describe('SyncService', () => {
  beforeEach(() => {
    getIdToken.mockReset().mockResolvedValue({ token: 'id-token' });
    getCurrentUser.mockReset();
    storageGet.mockReset();
    storageSet.mockReset();
    setDoc.mockReset().mockResolvedValue(undefined);
    getDoc.mockReset();
    prefs.clear();
  });

  it('throws when no user is signed in', async () => {
    getCurrentUser.mockResolvedValue(null);
    await expect(SyncService.backupToCloud()).rejects.toThrow('User not signed in');
  });

  it('chunks transactions and writes backup documents', async () => {
    getCurrentUser.mockResolvedValue({ uid: 'user-1' });
    const transactions = Array.from({ length: 3 }, (_, i) => ({ id: `t${i}`, amount: i }));
    storageGet.mockImplementation(async (key: string) => {
      if (key === 'transactions') return transactions;
      if (key === 'categories') return [{ name: 'Food' }];
      return null;
    });

    await expect(SyncService.backupToCloud()).resolves.toBe(true);
    expect(setDoc).toHaveBeenCalled();
    expect(getIdToken).toHaveBeenCalled();
  });

  it('restores chunked transactions into secure storage', async () => {
    getCurrentUser.mockResolvedValue({ uid: 'user-1' });
    getDoc.mockImplementation(async (path: string) => {
      if (path === 'users/user-1') return { exists: () => true };
      if (path === 'users/user-1/data/transactions_meta') {
        return { exists: () => true, data: () => ({ totalChunks: 1 }) };
      }
      if (path === 'users/user-1/transactions/chunk_0') {
        return { exists: () => true, data: () => ({ data: [{ id: 't1', amount: 10 }] }) };
      }
      return { exists: () => false };
    });

    await expect(SyncService.restoreFromCloud()).resolves.toBe(true);
    expect(storageSet).toHaveBeenCalledWith('transactions', [{ id: 't1', amount: 10 }]);
  });

  it('restores subscriptions saved by backupToCloud', async () => {
    getCurrentUser.mockResolvedValue({ uid: 'user-1' });
    const subs = [{ id: 'sub-0', merchant: 'Streamly', amount: 199 }];
    getDoc.mockImplementation(async (path: string) => {
      if (path === 'users/user-1') return { exists: () => true };
      if (path === 'users/user-1/data/subscriptions') {
        return { exists: () => true, data: () => ({ value: subs }) };
      }
      return { exists: () => false };
    });

    await expect(SyncService.restoreFromCloud()).resolves.toBe(true);
    expect(storageSet).toHaveBeenCalledWith('subscriptions', subs);
  });

  it('backs up accounts, split bills and friends', async () => {
    getCurrentUser.mockResolvedValue({ uid: 'user-1' });
    const accounts = [{ id: 'a1', name: 'Wallet' }];
    storageGet.mockImplementation(async (key: string) => (key === 'accounts' ? accounts : null));
    prefs.set('splitExpenses', JSON.stringify([{ id: 's1' }]));
    prefs.set('friends', JSON.stringify([{ id: 'f1', name: 'Asha' }]));

    await expect(SyncService.backupToCloud()).resolves.toBe(true);
    const written = Object.fromEntries(
      setDoc.mock.calls.map(([path, body]) => [path, (body as { value?: unknown }).value])
    );
    expect(written['users/user-1/data/accounts']).toEqual(accounts);
    expect(written['users/user-1/data/splitExpenses']).toEqual([{ id: 's1' }]);
    expect(written['users/user-1/data/friends']).toEqual([{ id: 'f1', name: 'Asha' }]);
  });

  it('restores split bills and friends to where Split Bills reads them', async () => {
    getCurrentUser.mockResolvedValue({ uid: 'user-1' });
    getDoc.mockImplementation(async (path: string) => {
      if (path === 'users/user-1') return { exists: () => true };
      if (path === 'users/user-1/data/splitExpenses') {
        return { exists: () => true, data: () => ({ value: [{ id: 's1' }] }) };
      }
      if (path === 'users/user-1/data/friends') {
        return { exists: () => true, data: () => ({ value: [{ id: 'f1', name: 'Asha' }] }) };
      }
      if (path === 'users/user-1/data/accounts') {
        return { exists: () => true, data: () => ({ value: [{ id: 'a1', name: 'Wallet' }] }) };
      }
      return { exists: () => false };
    });

    await expect(SyncService.restoreFromCloud()).resolves.toBe(true);
    expect(JSON.parse(prefs.get('splitExpenses')!)).toEqual([{ id: 's1' }]);
    expect(JSON.parse(prefs.get('friends')!)).toEqual([{ id: 'f1', name: 'Asha' }]);
    expect(storageSet).toHaveBeenCalledWith('accounts', [{ id: 'a1', name: 'Wallet' }]);
    expect(storageSet).not.toHaveBeenCalledWith('friends', expect.anything());
  });

  it('returns false when no cloud backup exists', async () => {
    getCurrentUser.mockResolvedValue({ uid: 'user-1' });
    getDoc.mockResolvedValue({ exists: () => false });
    await expect(SyncService.restoreFromCloud()).resolves.toBe(false);
  });
});
