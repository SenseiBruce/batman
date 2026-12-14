import { Preferences } from '@capacitor/preferences';
import { SecureStorageService } from './secureStorageService';

/**
 * One place for the Gemini API key.
 *
 * The key lives only in SecureStorageService (Android Keystore on device).
 * Older builds also wrote it in plain text to localStorage and read it from
 * plain Preferences; those copies are moved into secure storage once and then
 * removed, so the key is never left readable outside the keystore.
 */
export const GEMINI_KEY_STORAGE_KEY = 'gemini_api_key';

type Listener = (key: string | null) => void;
const listeners = new Set<Listener>();

function readLegacyLocalStorage(): string | null {
  try {
    return typeof localStorage === 'undefined'
      ? null
      : localStorage.getItem(GEMINI_KEY_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function clearLegacyCopies(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(GEMINI_KEY_STORAGE_KEY);
  } catch {
    // Storage can be unavailable (private mode, tests); nothing to clear then.
  }
  try {
    await Preferences.remove({ key: GEMINI_KEY_STORAGE_KEY });
  } catch {
    // Ignore: the plain Preferences copy may never have existed.
  }
}

function clean(key: string | null | undefined): string | null {
  const trimmed = typeof key === 'string' ? key.trim() : '';
  return trimmed ? trimmed : null;
}

/**
 * Read the saved key. Moves a key left by an older build into secure storage
 * and deletes the plain-text copies.
 */
export async function loadGeminiKey(): Promise<string | null> {
  const secure = clean(await SecureStorageService.get<string>(GEMINI_KEY_STORAGE_KEY));
  if (secure) {
    await clearLegacyCopies();
    return secure;
  }

  let legacy = clean(readLegacyLocalStorage());
  if (!legacy) {
    try {
      const { value } = await Preferences.get({ key: GEMINI_KEY_STORAGE_KEY });
      legacy = clean(value);
    } catch {
      legacy = null;
    }
  }
  if (!legacy) return null;

  await SecureStorageService.set(GEMINI_KEY_STORAGE_KEY, legacy);
  await clearLegacyCopies();
  return legacy;
}

/** Save a new key (trimmed). An empty key removes it. */
export async function saveGeminiKey(key: string): Promise<string | null> {
  const value = clean(key);
  if (value) {
    await SecureStorageService.set(GEMINI_KEY_STORAGE_KEY, value);
  } else {
    await SecureStorageService.remove(GEMINI_KEY_STORAGE_KEY);
  }
  await clearLegacyCopies();
  listeners.forEach((listener) => listener(value));
  return value;
}

/** Be told when the key is saved or removed. Returns an unsubscribe function. */
export function onGeminiKeyChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
