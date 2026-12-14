import { beforeEach, describe, expect, it, vi } from 'vitest';

const { secure, prefs } = vi.hoisted(() => ({
  secure: new Map<string, unknown>(),
  prefs: new Map<string, string>(),
}));

vi.mock('./secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(async (key: string) => (secure.has(key) ? secure.get(key) : null)),
    set: vi.fn(async (key: string, value: unknown) => {
      secure.set(key, value);
    }),
    remove: vi.fn(async (key: string) => {
      secure.delete(key);
    }),
  },
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null })),
    remove: vi.fn(async ({ key }: { key: string }) => {
      prefs.delete(key);
    }),
  },
}));

import {
  GEMINI_KEY_STORAGE_KEY,
  loadGeminiKey,
  onGeminiKeyChange,
  saveGeminiKey,
} from './geminiKeyStore';

describe('geminiKeyStore', () => {
  beforeEach(() => {
    secure.clear();
    prefs.clear();
    localStorage.clear();
  });

  it('returns null when no key was ever saved', async () => {
    await expect(loadGeminiKey()).resolves.toBeNull();
  });

  it('reads the key from secure storage and deletes plain-text copies', async () => {
    secure.set(GEMINI_KEY_STORAGE_KEY, 'secure-key');
    localStorage.setItem(GEMINI_KEY_STORAGE_KEY, 'old-copy');
    prefs.set(GEMINI_KEY_STORAGE_KEY, 'old-pref');

    await expect(loadGeminiKey()).resolves.toBe('secure-key');
    expect(localStorage.getItem(GEMINI_KEY_STORAGE_KEY)).toBeNull();
    expect(prefs.has(GEMINI_KEY_STORAGE_KEY)).toBe(false);
  });

  it('moves a key from localStorage into secure storage', async () => {
    localStorage.setItem(GEMINI_KEY_STORAGE_KEY, '  legacy-local  ');

    await expect(loadGeminiKey()).resolves.toBe('legacy-local');
    expect(secure.get(GEMINI_KEY_STORAGE_KEY)).toBe('legacy-local');
    expect(localStorage.getItem(GEMINI_KEY_STORAGE_KEY)).toBeNull();
  });

  it('moves a key from plain Preferences into secure storage', async () => {
    prefs.set(GEMINI_KEY_STORAGE_KEY, 'legacy-pref');

    await expect(loadGeminiKey()).resolves.toBe('legacy-pref');
    expect(secure.get(GEMINI_KEY_STORAGE_KEY)).toBe('legacy-pref');
    expect(prefs.has(GEMINI_KEY_STORAGE_KEY)).toBe(false);
  });

  it('saves a trimmed key and tells listeners', async () => {
    const listener = vi.fn();
    const stop = onGeminiKeyChange(listener);
    localStorage.setItem(GEMINI_KEY_STORAGE_KEY, 'stale');

    await expect(saveGeminiKey('  new-key ')).resolves.toBe('new-key');
    expect(secure.get(GEMINI_KEY_STORAGE_KEY)).toBe('new-key');
    expect(localStorage.getItem(GEMINI_KEY_STORAGE_KEY)).toBeNull();
    expect(listener).toHaveBeenCalledWith('new-key');

    stop();
    await saveGeminiKey('another');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('removes the key when saved empty', async () => {
    secure.set(GEMINI_KEY_STORAGE_KEY, 'old');
    await expect(saveGeminiKey('   ')).resolves.toBeNull();
    expect(secure.has(GEMINI_KEY_STORAGE_KEY)).toBe(false);
  });
});
