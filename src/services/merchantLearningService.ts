import { SecureStorageService } from './secureStorageService';

export interface MerchantLearning {
    merchantName: string;
    category: string;
    learnedAt: string;
    usageCount: number;
}

const STORAGE_KEY = 'merchant_learnings';

/** Shorter names than this only match exactly, so "UPI" cannot claim every UPI payee. */
const MIN_PARTIAL_LENGTH = 4;

/** Names that say nothing about the payee; learning them would recategorize everything. */
const GENERIC_NAMES = new Set(['', 'unknown', 'other', 'others', 'na', 'n/a', 'upi', 'bank']);

/** Lower case, trimmed, inner spaces collapsed. */
export function normalizeMerchant(name: string): string {
  return (name || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** True when a merchant name is specific enough to learn a category from. */
export function isLearnableMerchant(name: string): boolean {
  return !GENERIC_NAMES.has(normalizeMerchant(name));
}

/**
 * The learned category for a merchant: an exact name first, then the longest
 * learned name found inside the merchant ("Swiggy" for "Swiggy Bangalore"),
 * then a learned name that contains the merchant. Partial matches need at
 * least four letters on the shorter side.
 */
export function findLearnedCategory(
  learnings: MerchantLearning[],
  merchantName: string
): string | null {
  const name = normalizeMerchant(merchantName);
  if (!isLearnableMerchant(name)) return null;

  const usable = learnings
    .map((l) => ({ key: normalizeMerchant(l.merchantName), category: l.category }))
    .filter((l) => isLearnableMerchant(l.key) && l.category);

  const exact = usable.find((l) => l.key === name);
  if (exact) return exact.category;

  const inside = usable
    .filter((l) => l.key.length >= MIN_PARTIAL_LENGTH && name.includes(l.key))
    .sort((a, b) => b.key.length - a.key.length)[0];
  if (inside) return inside.category;

  if (name.length < MIN_PARTIAL_LENGTH) return null;
  const around = usable
    .filter((l) => l.key.includes(name))
    .sort((a, b) => a.key.length - b.key.length)[0];
  return around ? around.category : null;
}

export class MerchantLearningService {
    /**
     * Learn a merchant -> category mapping
     */
    static async learnMapping(merchantName: string, category: string): Promise<void> {
        if (!isLearnableMerchant(merchantName) || !category) return;
        const learnings = await this.getAllLearnings();
        const key = normalizeMerchant(merchantName);
        const existing = learnings.find(l => normalizeMerchant(l.merchantName) === key);

        if (existing) {
            // Update existing learning
            existing.category = category;
            existing.usageCount++;
            existing.learnedAt = new Date().toISOString();
        } else {
            // Add new learning
            learnings.push({
                merchantName: merchantName.trim(),
                category,
                learnedAt: new Date().toISOString(),
                usageCount: 1
            });
        }

        await SecureStorageService.set(STORAGE_KEY, learnings);
    }

    /**
     * Get learned category for a merchant
     */
    static async getLearnedCategory(merchantName: string): Promise<string | null> {
        return findLearnedCategory(await this.getAllLearnings(), merchantName);
    }

    /**
     * Get all learned mappings
     */
    static async getAllLearnings(): Promise<MerchantLearning[]> {
        const data = await SecureStorageService.get<MerchantLearning[]>(STORAGE_KEY);
        return data || [];
    }

    /**
     * Clear all learnings
     */
    static async clearAllLearnings(): Promise<void> {
        await SecureStorageService.remove(STORAGE_KEY);
    }

    /**
     * Get top merchants (by usage count)
     */
    static async getTopMerchants(limit: number = 10): Promise<MerchantLearning[]> {
        const learnings = await this.getAllLearnings();
        return learnings
            .sort((a, b) => b.usageCount - a.usageCount)
            .slice(0, limit);
    }

    /**
     * Export learnings as JSON string
     */
    static async exportLearnings(): Promise<string> {
        const learnings = await this.getAllLearnings();
        return JSON.stringify(learnings, null, 2);
    }

    /**
     * Import learnings from JSON string
     */
    static async importLearnings(jsonString: string): Promise<void> {
        try {
            const imported = JSON.parse(jsonString) as MerchantLearning[];
            if (!Array.isArray(imported)) {
                throw new Error('Invalid format: must be an array');
            }
            await SecureStorageService.set(STORAGE_KEY, imported);
        } catch (error) {
            console.error('Failed to import learnings:', error);
            throw new Error('Invalid import format');
        }
    }
}
