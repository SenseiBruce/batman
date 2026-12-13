import { beforeEach, describe, expect, it, vi } from 'vitest';

const { secure, categorizeTransaction, geminiCtor } = vi.hoisted(() => {
  const categorizeTransaction = vi.fn(async () => 'Entertainment');
  return {
    secure: new Map<string, unknown>(),
    categorizeTransaction,
    geminiCtor: vi.fn(),
  };
});

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async () => ({ value: null })),
    set: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
  },
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getMessages: vi.fn(),
  }),
  Capacitor: { getPlatform: () => 'web', isNativePlatform: () => false },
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

vi.mock('./geminiCategorizationService', () => ({
  GeminiCategorizationService: class {
    constructor(key: string) {
      geminiCtor(key);
    }
    categorizeTransaction = categorizeTransaction;
    categorizeBatch = vi.fn(async () => ({}));
  },
}));

vi.mock('./merchantLearningService', () => ({
  MerchantLearningService: {
    getLearnedCategory: vi.fn(async () => null),
    learnMapping: vi.fn(),
  },
}));

import { parseSmsToTransaction, resetGeminiServiceForTests } from './smsService';
import { saveGeminiKey } from './geminiKeyStore';

// Made-up message: an unknown shop whose amount no keyword or rule recognises.
const SMS = 'Rs. 777 sent To Zqvx Traders On 15-08-2026 Ref GEM1. Your A/c has been debited.';
const SMS_DATE = '2026-08-15T10:00:00.000Z';

describe('smsService Gemini fallback', () => {
  it('does not call Gemini per message unless asked, so sync can batch', async () => {
    secure.set('gemini_api_key', 'made-up-key');
    const tx = await parseSmsToTransaction(SMS, SMS_DATE, 'VM-HDFCBK');
    expect(tx?.category).toBe('Other');
    expect(categorizeTransaction).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    secure.clear();
    localStorage.clear();
    geminiCtor.mockClear();
    categorizeTransaction.mockClear();
    resetGeminiServiceForTests();
  });

  it('leaves the category as Other when no key is saved', async () => {
    const tx = await parseSmsToTransaction(SMS, SMS_DATE, 'VM-HDFCBK', { useAi: true });
    expect(tx?.category).toBe('Other');
    expect(geminiCtor).not.toHaveBeenCalled();
  });

  it('uses the key from secure storage, where Settings saves it', async () => {
    secure.set('gemini_api_key', 'made-up-key');
    const tx = await parseSmsToTransaction(SMS, SMS_DATE, 'VM-HDFCBK', { useAi: true });
    expect(geminiCtor).toHaveBeenCalledWith('made-up-key');
    expect(tx?.category).toBe('Entertainment');
  });

  it('picks up a key saved after the first message was read', async () => {
    await parseSmsToTransaction(SMS, SMS_DATE, 'VM-HDFCBK', { useAi: true });
    expect(geminiCtor).not.toHaveBeenCalled();

    await saveGeminiKey('later-key');
    const tx = await parseSmsToTransaction(SMS, SMS_DATE, 'VM-HDFCBK', { useAi: true });
    expect(geminiCtor).toHaveBeenCalledWith('later-key');
    expect(tx?.category).toBe('Entertainment');
  });
});
