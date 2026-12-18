import { Preferences } from '@capacitor/preferences';
import { SecureStorageService } from '../services/secureStorageService';

/**
 * Keys that SplitStorageService keeps as plain JSON in Preferences, not in
 * secure storage. Backups read and write them there so restores land where
 * Split Bills looks for them.
 */
export const PLAIN_BACKUP_KEYS = ['splitExpenses', 'friends'] as const;

const PLAIN = new Set<string>(PLAIN_BACKUP_KEYS);

/** Read one backup key from wherever the app keeps it. */
export async function readBackupValue<T>(key: string): Promise<T | null> {
  if (!PLAIN.has(key)) return SecureStorageService.get<T>(key);
  const { value } = await Preferences.get({ key });
  if (value === null || value === undefined) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

/** Write one backup key to wherever the app reads it from. */
export async function writeBackupValue(key: string, value: unknown): Promise<void> {
  if (!PLAIN.has(key)) {
    await SecureStorageService.set(key, value);
    return;
  }
  await Preferences.set({ key, value: JSON.stringify(value) });
}
