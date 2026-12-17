import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prefs, vault, platform } = vi.hoisted(() => ({
  prefs: new Map<string, string>(),
  vault: new Map<string, string>(),
  platform: { native: false },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => platform.native },
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      prefs.set(key, value);
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      prefs.delete(key);
    }),
    keys: vi.fn(async () => ({ keys: [...prefs.keys()] })),
  },
}));

vi.mock('@aparajita/capacitor-secure-storage', () => ({
  SecureStorage: {
    get: vi.fn(async (key: string) => vault.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      vault.set(key, value);
    }),
    remove: vi.fn(async (key: string) => vault.delete(key)),
    clear: vi.fn(async () => {
      vault.clear();
    }),
  },
}));

import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { SecureStorageService } from './secureStorageService';

const transactions = [{ id: 'tx1', amount: 240, type: 'debit', merchant: 'Cafe' }];

describe('SecureStorageService', () => {
  beforeEach(() => {
    prefs.clear();
    vault.clear();
    platform.native = false;
    vi.mocked(SecureStorage.get).mockClear();
    vi.mocked(SecureStorage.set).mockClear();
    vi.mocked(SecureStorage.remove).mockClear();
    vi.mocked(SecureStorage.clear).mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.mocked(SecureStorage.get).mockImplementation(async (key: string) => vault.get(key) ?? null);
    vi.mocked(SecureStorage.set).mockImplementation(async (key: string, value: unknown) => {
      vault.set(key, value as string);
    });
    vi.mocked(SecureStorage.remove).mockImplementation(async (key: string) => vault.delete(key));
    vi.mocked(SecureStorage.clear).mockImplementation(async () => {
      vault.clear();
    });
    vi.restoreAllMocks();
  });

  describe('in the browser', () => {
    it('keeps values as JSON in Preferences and never calls the phone vault', async () => {
      await SecureStorageService.set('transactions', transactions);
      expect(JSON.parse(prefs.get('secure_transactions')!)).toEqual(transactions);
      await expect(SecureStorageService.get('transactions')).resolves.toEqual(transactions);
      expect(SecureStorage.set).not.toHaveBeenCalled();
      expect(SecureStorage.get).not.toHaveBeenCalled();
    });

    it.each([
      ['a number', 450],
      ['a string', 'Asia/Kolkata'],
      ['false', false],
      ['zero', 0],
      ['an object', { monthly: 20000, categories: { Food: 6000 } }],
    ])('round-trips %s', async (_label, value) => {
      await SecureStorageService.set('value', value);
      await expect(SecureStorageService.get('value')).resolves.toEqual(value);
    });

    it('returns null for a missing key', async () => {
      await expect(SecureStorageService.get('missing')).resolves.toBeNull();
      await expect(SecureStorageService.has('missing')).resolves.toBe(false);
    });

    it('returns null for damaged JSON instead of throwing', async () => {
      prefs.set('secure_goals', '{not json');
      await expect(SecureStorageService.get('goals')).resolves.toBeNull();
    });

    it('removes a value', async () => {
      await SecureStorageService.set('goals', []);
      await expect(SecureStorageService.has('goals')).resolves.toBe(true);
      await SecureStorageService.remove('goals');
      await expect(SecureStorageService.has('goals')).resolves.toBe(false);
    });

    it('clear removes only its own keys', async () => {
      await SecureStorageService.set('transactions', transactions);
      await SecureStorageService.set('goals', []);
      prefs.set('encryption_salt', 'abc');
      prefs.set('theme', 'dark');

      await SecureStorageService.clear();

      expect([...prefs.keys()].sort()).toEqual(['encryption_salt', 'theme']);
      expect(SecureStorage.clear).not.toHaveBeenCalled();
    });
  });

  describe('on a phone', () => {
    beforeEach(() => {
      platform.native = true;
    });

    it('keeps values in the phone vault, not in Preferences', async () => {
      await SecureStorageService.set('transactions', transactions);
      expect(vault.has('transactions')).toBe(true);
      expect(prefs.has('secure_transactions')).toBe(false);
      await expect(SecureStorageService.get('transactions')).resolves.toEqual(transactions);
    });

    it('moves a value an older build left in Preferences into the vault', async () => {
      prefs.set('secure_transactions', JSON.stringify(transactions));

      await expect(SecureStorageService.get('transactions')).resolves.toEqual(transactions);

      expect(JSON.parse(vault.get('transactions')!)).toEqual(transactions);
      expect(prefs.has('secure_transactions')).toBe(false);
    });

    it('still returns the old value when moving it fails, and keeps the copy', async () => {
      prefs.set('secure_goals', '[]');
      vi.mocked(SecureStorage.set).mockRejectedValueOnce(new Error('keystore busy'));

      await expect(SecureStorageService.get('goals')).resolves.toEqual([]);
      expect(prefs.get('secure_goals')).toBe('[]');
    });

    it('falls back to Preferences when the vault cannot write', async () => {
      vi.mocked(SecureStorage.set).mockRejectedValueOnce(new Error('no screen lock'));

      await SecureStorageService.set('goals', [{ id: 'g1' }]);

      expect(prefs.get('secure_fallback:goals')).toBe(JSON.stringify([{ id: 'g1' }]));
      await expect(SecureStorageService.get('goals')).resolves.toEqual([{ id: 'g1' }]);
    });

    it('returns the newest value after a write that fell back, not the older vault copy', async () => {
      await SecureStorageService.set('transactions', [{ id: 'old' }]);
      vi.mocked(SecureStorage.set).mockRejectedValueOnce(new Error('no screen lock'));
      await SecureStorageService.set('transactions', [{ id: 'new' }]);

      await expect(SecureStorageService.get('transactions')).resolves.toEqual([{ id: 'new' }]);
      // The newer value is moved into the vault, so the next read still has it.
      expect(JSON.parse(vault.get('transactions')!)).toEqual([{ id: 'new' }]);
      expect(prefs.has('secure_fallback:transactions')).toBe(false);
      await expect(SecureStorageService.get('transactions')).resolves.toEqual([{ id: 'new' }]);
    });

    it('keeps the fallback while the vault still cannot write', async () => {
      await SecureStorageService.set('goals', ['old']);
      vi.mocked(SecureStorage.set).mockRejectedValue(new Error('no screen lock'));
      await SecureStorageService.set('goals', ['new']);

      await expect(SecureStorageService.get('goals')).resolves.toEqual(['new']);
      expect(prefs.get('secure_fallback:goals')).toBe('["new"]');
    });

    it('drops the fallback copy once the vault can write again', async () => {
      vi.mocked(SecureStorage.set).mockRejectedValueOnce(new Error('no screen lock'));
      await SecureStorageService.set('goals', ['fallback']);
      expect(prefs.has('secure_fallback:goals')).toBe(true);

      await SecureStorageService.set('goals', ['newest']);

      expect(prefs.has('secure_fallback:goals')).toBe(false);
      await expect(SecureStorageService.get('goals')).resolves.toEqual(['newest']);
    });

    it('prefers the vault over a copy an older build left in Preferences', async () => {
      // Older builds wrote failed secure writes here and never removed them,
      // so such a copy can be older than the vault.
      vault.set('goals', '["vault"]');
      prefs.set('secure_goals', '["stale"]');

      await expect(SecureStorageService.get('goals')).resolves.toEqual(['vault']);
      expect(vault.get('goals')).toBe('["vault"]');
    });

    it('removes an older build copy after a good write', async () => {
      prefs.set('secure_goals', '["stale"]');
      await SecureStorageService.set('goals', ['fresh']);
      expect(prefs.has('secure_goals')).toBe(false);
    });

    it('reads Preferences when the vault cannot read', async () => {
      vi.mocked(SecureStorage.get).mockRejectedValue(new Error('locked'));
      await expect(SecureStorageService.get('goals')).resolves.toBeNull();

      prefs.set('secure_goals', '[1]');
      await expect(SecureStorageService.get('goals')).resolves.toEqual([1]);
    });

    it('remove clears every copy, even if the vault throws', async () => {
      vault.set('goals', '[]');
      prefs.set('secure_goals', '[]');
      prefs.set('secure_fallback:goals', '[]');
      vi.mocked(SecureStorage.remove).mockRejectedValueOnce(new Error('not found'));

      await SecureStorageService.remove('goals');

      expect(prefs.has('secure_goals')).toBe(false);
      expect(prefs.has('secure_fallback:goals')).toBe(false);
    });

    it('clear empties the vault and the Preferences copies, even if the vault throws', async () => {
      vault.set('transactions', '[]');
      prefs.set('secure_goals', '[]');
      prefs.set('secure_fallback:transactions', '[]');
      prefs.set('theme', 'dark');
      vi.mocked(SecureStorage.clear).mockRejectedValueOnce(new Error('keystore busy'));

      await SecureStorageService.clear();

      expect(SecureStorage.clear).toHaveBeenCalledTimes(1);
      expect([...prefs.keys()]).toEqual(['theme']);
    });
  });
});
