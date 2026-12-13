import { beforeEach, describe, expect, it, vi } from 'vitest';

const { preferencesGet, getLearnedCategory } = vi.hoisted(() => ({
  preferencesGet: vi.fn(async () => ({ value: null as string | null })),
  getLearnedCategory: vi.fn(async (_merchant?: string) => null as string | null),
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: preferencesGet,
    set: vi.fn(async () => undefined),
  },
}));

vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getMessages: vi.fn(),
  }),
  Capacitor: {
    getPlatform: () => 'web',
  },
}));

vi.mock('./secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(),
    set: vi.fn(),
  },
}));

vi.mock('./geminiCategorizationService', () => ({
  GeminiCategorizationService: vi.fn(),
}));

vi.mock('./merchantLearningService', () => ({
  MerchantLearningService: {
    getLearnedCategory: (merchant: string) => getLearnedCategory(merchant),
    learnMapping: vi.fn(),
  },
}));

import { extractAmount, extractSmsDate, extractType, parseSmsToTransaction } from './smsService';
import { NON_TRANSACTION_FIXTURES, TRANSACTION_FIXTURES } from './__fixtures__/bankSms';

// Fixed SMS timestamp, used only when the body carries no full date.
const smsDate = '2025-11-08T09:30:00.000Z';

describe('bank SMS fixtures', () => {
  beforeEach(() => {
    preferencesGet.mockResolvedValue({ value: null });
    getLearnedCategory.mockResolvedValue(null);
  });

  it.each(TRANSACTION_FIXTURES.map((f) => [f.name, f] as const))('parses %s', async (_name, f) => {
    const tx = await parseSmsToTransaction(f.body, smsDate, 'XX-BANK');
    expect(tx).not.toBeNull();
    const expected = f.expected!;
    expect(tx!.amount).toBe(expected.amount);
    expect(tx!.type).toBe(expected.type);
    if (expected.merchant !== undefined) expect(tx!.merchant).toBe(expected.merchant);
    expect(tx!.date.slice(0, 10)).toBe(expected.date ?? smsDate.slice(0, 10));
  });

  it.each(NON_TRANSACTION_FIXTURES.map((f) => [f.name, f] as const))(
    'ignores %s',
    async (_name, f) => {
      expect(await parseSmsToTransaction(f.body, smsDate, 'XX-BANK')).toBeNull();
    }
  );
});

describe('extractAmount', () => {
  it('reads Indian digit grouping', () => {
    expect(extractAmount('INR 1,45,000.00 deposited')).toBe(145000);
    expect(extractAmount('Rs. 12,34,567.8 credited')).toBe(1234567.8);
  });

  it('keeps a single decimal digit', () => {
    expect(extractAmount('Spent Rs.412.5 From HDFC Bank Card')).toBe(412.5);
  });

  it('returns null without a currency marker', () => {
    expect(extractAmount('1200 debited')).toBeNull();
  });
});

describe('extractSmsDate', () => {
  it('reads ISO dates without swapping day and year', () => {
    expect(extractSmsDate('On 2025-11-11:19:42:07 Bal')).toBe('2025-11-11');
  });

  it('reads month-name dates', () => {
    expect(extractSmsDate('on 12-NOV-25. Info')).toBe('2025-11-12');
    expect(extractSmsDate('on 7Dec2025 at')).toBe('2025-12-07');
  });

  it('reads day-first numeric dates', () => {
    expect(extractSmsDate('on 05/11/2025')).toBe('2025-11-05');
  });

  it('rejects impossible dates', () => {
    expect(extractSmsDate('ref 45-17-25')).toBeNull();
  });
});

describe('extractType', () => {
  it('uses the first verb in the message', () => {
    expect(extractType('Rs 500 credited to your a/c. Amount was sent by RAVI.')).toBe('credit');
    expect(extractType('Rs 500 debited from a/c XX1; credited to a/c XX2')).toBe('debit');
  });
});
