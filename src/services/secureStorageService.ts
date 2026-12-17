import { Preferences } from '@capacitor/preferences';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { Capacitor } from '@capacitor/core';

/**
 * Secure Storage Service
 * Uses hardware-backed encryption (Android Keystore / iOS Keychain) via @aparajita/capacitor-secure-storage.
 * Includes automatic migration from insecure Preferences storage.
 */
/** Where web builds, and builds before secure storage, keep a value. */
const legacyKey = (key: string) => `secure_${key}`;
/**
 * Where a phone keeps a value whose secure write failed (for example while no
 * screen lock is set). It is always newer than the vault copy, because every
 * good vault write removes it. The ":" keeps it apart from any legacy key.
 */
const fallbackKey = (key: string) => `secure_fallback:${key}`;

export class SecureStorageService {

    /**
     * Store data securely
     */
    static async set(key: string, value: any): Promise<void> {
        const jsonString = JSON.stringify(value);

        if (!Capacitor.isNativePlatform()) {
            // Fallback for web/dev
            await Preferences.set({ key: legacyKey(key), value: jsonString });
            return;
        }

        try {
            // Plugin API: set(key, value)
            await SecureStorage.set(key, jsonString);
        } catch (error) {
            console.error('SecureStorage set error:', error);
            // Keep it in Preferences until the vault can take it, marked as newer.
            await Preferences.set({ key: fallbackKey(key), value: jsonString });
            return;
        }

        // The vault holds the newest value now: drop older Preferences copies,
        // so none of them can be read back or migrated over it later.
        await this.removeQuietly(fallbackKey(key));
        await this.removeQuietly(legacyKey(key));
    }

    /**
     * Retrieve data with auto-migration from insecure storage
     */
    static async get<T>(key: string): Promise<T | null> {
        if (!Capacitor.isNativePlatform()) {
            const { value } = await Preferences.get({ key: legacyKey(key) });
            return this.parse<T>(key, value);
        }

        // 1. A write that fell back to Preferences is newer than the vault copy.
        const fallback = (await Preferences.get({ key: fallbackKey(key) })).value;
        if (fallback) {
            return this.parse<T>(key, fallback, true);
        }

        // 2. Secure Storage
        try {
            // Plugin API: get(key) returns Promise<DataType | null>
            // Since we stored a string, it should return a string
            const result = await SecureStorage.get(key);
            if (result != null) {
                return this.parse<T>(key, result as string);
            }
        } catch {
            // Key not found or other error, proceed to check insecure storage
        }

        // 3. Data from a build before secure storage (Migration Path)
        const legacy = (await Preferences.get({ key: legacyKey(key) })).value;
        return this.parse<T>(key, legacy, true);
    }

    /**
     * Parse a stored value. With `migrate`, a value read from Preferences on a
     * phone is moved into Secure Storage.
     */
    private static async parse<T>(key: string, value: string | null, migrate = false): Promise<T | null> {
        if (!value) {
            return null;
        }

        let parsed: T;
        try {
            parsed = JSON.parse(value) as T;
        } catch (error) {
            console.error(`Failed to parse data for key: ${key}`, error);
            return null;
        }

        if (migrate) {
            try {
                await SecureStorage.set(key, value);
                await this.removeQuietly(fallbackKey(key));
                await this.removeQuietly(legacyKey(key));
                console.log(`Migrated ${key} to SecureStorage`);
            } catch (e) {
                console.warn('Migration to SecureStorage failed:', e);
            }
        }

        return parsed;
    }

    private static async removeQuietly(prefKey: string): Promise<void> {
        try {
            await Preferences.remove({ key: prefKey });
        } catch {
            // A leftover copy is cleaned up on the next good write.
        }
    }

    /**
     * Remove data
     */
    static async remove(key: string): Promise<void> {
        try {
            if (Capacitor.isNativePlatform()) {
                await SecureStorage.remove(key);
            }
        } catch {
            // Ignore if not found
        }
        // Always try to remove from preferences too (cleanup)
        await Preferences.remove({ key: legacyKey(key) });
        await Preferences.remove({ key: fallbackKey(key) });
    }

    /**
     * Clear all secure data
     */
    static async clear(): Promise<void> {
        if (Capacitor.isNativePlatform()) {
            try {
                await SecureStorage.clear();
            } catch (e) {
                console.error('SecureStorage clear error:', e);
            }
        }

        // Clear legacy preferences
        const { keys } = await Preferences.keys();
        const secureKeys = keys.filter(k => k.startsWith('secure_'));
        for (const key of secureKeys) {
            await Preferences.remove({ key });
        }
    }

    /**
     * Check if key exists
     */
    static async has(key: string): Promise<boolean> {
        const val = await this.get(key);
        return val !== null;
    }
}
