import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MerchantLearningService,
  findLearnedCategory,
  isLearnableMerchant,
} from './merchantLearningService';
import { SecureStorageService } from './secureStorageService';

vi.mock('./secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(),
    set: vi.fn(),
    remove: vi.fn(),
  },
}));

describe('MerchantLearningService', () => {
  beforeEach(() => {
    vi.mocked(SecureStorageService.get).mockReset();
    vi.mocked(SecureStorageService.set).mockReset();
    vi.mocked(SecureStorageService.remove).mockReset();
    vi.mocked(SecureStorageService.get).mockResolvedValue([]);
    vi.mocked(SecureStorageService.set).mockResolvedValue(undefined);
  });

  it('stores a new merchant-to-category mapping', async () => {
    await MerchantLearningService.learnMapping('Swiggy', 'Food & Dining');

    expect(SecureStorageService.set).toHaveBeenCalledWith('merchant_learnings', [
      expect.objectContaining({
        merchantName: 'Swiggy',
        category: 'Food & Dining',
        usageCount: 1,
      }),
    ]);
  });

  it('updates an existing mapping case-insensitively and bumps usage', async () => {
    vi.mocked(SecureStorageService.get).mockResolvedValue([
      {
        merchantName: 'swiggy',
        category: 'Shopping',
        learnedAt: '2026-01-01T00:00:00.000Z',
        usageCount: 2,
      },
    ]);

    await MerchantLearningService.learnMapping('Swiggy', 'Food & Dining');

    const saved = vi.mocked(SecureStorageService.set).mock.calls[0][1] as Array<{
      category: string;
      usageCount: number;
    }>;
    expect(saved).toHaveLength(1);
    expect(saved[0].category).toBe('Food & Dining');
    expect(saved[0].usageCount).toBe(3);
  });

  it('returns a learned category by exact then partial match', async () => {
    vi.mocked(SecureStorageService.get).mockResolvedValue([
      {
        merchantName: 'Swiggy',
        category: 'Food & Dining',
        learnedAt: '2026-01-01T00:00:00.000Z',
        usageCount: 1,
      },
    ]);

    expect(await MerchantLearningService.getLearnedCategory('swiggy')).toBe('Food & Dining');
    expect(await MerchantLearningService.getLearnedCategory('Swiggy Bangalore')).toBe(
      'Food & Dining'
    );
    expect(await MerchantLearningService.getLearnedCategory('Zomato')).toBeNull();
  });

  it('trims the name it stores and ignores generic names', async () => {
    await MerchantLearningService.learnMapping('  Swiggy ', 'Food & Dining');
    expect(SecureStorageService.set).toHaveBeenCalledWith('merchant_learnings', [
      expect.objectContaining({ merchantName: 'Swiggy' }),
    ]);

    vi.mocked(SecureStorageService.set).mockClear();
    await MerchantLearningService.learnMapping('Unknown', 'Food & Dining');
    await MerchantLearningService.learnMapping('   ', 'Food & Dining');
    await MerchantLearningService.learnMapping('Swiggy', '');
    expect(SecureStorageService.set).not.toHaveBeenCalled();
  });
});

describe('findLearnedCategory', () => {
  const learned = (merchantName: string, category: string) => ({
    merchantName,
    category,
    learnedAt: '2026-01-01T00:00:00.000Z',
    usageCount: 1,
  });

  it('prefers an exact name, then the most specific name inside the merchant', () => {
    const list = [
      learned('Amazon', 'Shopping'),
      learned('Amazon Prime', 'Entertainment'),
      learned('amazon prime video', 'Subscriptions'),
    ];
    expect(findLearnedCategory(list, 'Amazon Prime')).toBe('Entertainment');
    expect(findLearnedCategory(list, 'AMAZON PRIME VIDEO IN')).toBe('Subscriptions');
    expect(findLearnedCategory(list, 'Amazon Pay India')).toBe('Shopping');
  });

  it('finds a learned name that contains the merchant', () => {
    expect(findLearnedCategory([learned('Swiggy Instamart', 'Groceries')], 'Instamart')).toBe(
      'Groceries'
    );
  });

  it('does not let a short or generic learned name claim other merchants', () => {
    const list = [learned('A', 'Food & Dining'), learned('UPI', 'Transfers'), learned('', 'Other')];
    expect(findLearnedCategory(list, 'Apollo Pharmacy')).toBeNull();
    expect(findLearnedCategory(list, 'UPI-RAHUL')).toBeNull();
    expect(findLearnedCategory([learned('Swiggy', 'Food & Dining')], 'Sw')).toBeNull();
  });

  it('gives nothing for a blank or unknown merchant', () => {
    const list = [learned('Swiggy', 'Food & Dining'), learned('Unknown', 'Shopping')];
    expect(findLearnedCategory(list, '')).toBeNull();
    expect(findLearnedCategory(list, 'Unknown')).toBeNull();
  });

  it('collapses spacing and case when comparing', () => {
    expect(findLearnedCategory([learned('Big  Basket', 'Groceries')], ' big basket ')).toBe(
      'Groceries'
    );
    expect(isLearnableMerchant(' N/A ')).toBe(false);
  });
});
