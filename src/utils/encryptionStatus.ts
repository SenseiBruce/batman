/**
 * What Settings can truthfully say about how the app's data is stored.
 *
 * SecureStorageService keeps data in the phone's encrypted secure storage on
 * Android and iOS. On the web, or when the phone's secure storage refuses a
 * write, it falls back to plain Preferences under a `secure_` key. Split
 * bills, friends and learned categories always use plain Preferences.
 */
export type EncryptionState = 'on' | 'partial' | 'off' | 'unknown';

export interface EncryptionStatus {
  state: EncryptionState;
  /** Short badge text. */
  label: string;
  /** One or two sentences under the row. */
  detail: string;
}

/** Prefix SecureStorageService uses for its plain Preferences fallback. */
export const PLAIN_FALLBACK_PREFIX = 'secure_';

const ALWAYS_PLAIN = 'Split bills, friends and learned categories are kept in regular app storage.';

/**
 * @param plainFallbackCount number of `secure_` keys in plain Preferences, or
 *   null when they could not be listed.
 */
export function describeEncryption(platform: string, plainFallbackCount: number | null): EncryptionStatus {
  if (platform !== 'android' && platform !== 'ios') {
    return {
      state: 'off',
      label: 'Off',
      detail: "In the browser, your data is saved in this browser's storage without encryption.",
    };
  }

  if (plainFallbackCount === null) {
    return {
      state: 'unknown',
      label: 'Unknown',
      detail: "Couldn't check this phone's storage just now.",
    };
  }

  const keystore = platform === 'ios' ? 'iOS Keychain' : 'Android Keystore';

  if (plainFallbackCount > 0) {
    const items = plainFallbackCount === 1 ? '1 item' : `${plainFallbackCount} items`;
    return {
      state: 'partial',
      label: 'Partial',
      detail:
        `${items} could not be saved to this phone's secure storage and ${plainFallbackCount === 1 ? 'is' : 'are'} kept unencrypted. ` +
        ALWAYS_PLAIN,
    };
  }

  return {
    state: 'on',
    label: 'On',
    detail: `Transactions, accounts, budgets and settings are encrypted with the ${keystore}. ${ALWAYS_PLAIN}`,
  };
}

/**
 * Number of distinct items that have a plain copy of secure data in
 * Preferences: `secure_<key>` (older builds and the fallback) and
 * `secure_fallback:<key>` count once per key.
 */
export function countPlainFallbackKeys(keys: string[]): number {
  const items = new Set<string>();
  for (const k of keys) {
    if (!k.startsWith(PLAIN_FALLBACK_PREFIX)) continue;
    const rest = k.slice(PLAIN_FALLBACK_PREFIX.length);
    items.add(rest.startsWith('fallback:') ? rest.slice('fallback:'.length) : rest);
  }
  return items.size;
}
