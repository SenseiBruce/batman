import { Preferences } from '@capacitor/preferences';

/**
 * Encryption Service using Web Crypto API (AES-GCM)
 * Provides secure encryption/decryption for sensitive data
 */

const ALGORITHM = 'AES-GCM';
const KEY_LENGTH = 256;
const IV_LENGTH = 12; // 96 bits for GCM
const SALT_LENGTH = 16;
const TAG_LENGTH = 16; // GCM authentication tag, appended by encrypt()
const SALT_KEY = 'encryption_salt';
const DECRYPT_FAILED = 'Could not decrypt: wrong PIN or damaged data.';

export class EncryptionService {
    private static encryptionKey: CryptoKey | null = null;
    /** Salt lookup in progress, shared so two first-time calls cannot make two salts. */
    private static saltRequest: Promise<Uint8Array> | null = null;

    /**
     * Initialize encryption with user's PIN
     */
    static async initialize(pin: string): Promise<void> {
        if (!pin) {
            throw new Error('A PIN is needed to set up encryption.');
        }
        const salt = await this.getOrCreateSalt();
        this.encryptionKey = await this.deriveKey(pin, salt);
    }

    /**
     * Get or create a random salt for key derivation
     */
    private static getOrCreateSalt(): Promise<Uint8Array> {
        if (!this.saltRequest) {
            this.saltRequest = this.readOrCreateSalt().finally(() => {
                this.saltRequest = null;
            });
        }
        return this.saltRequest;
    }

    private static async readOrCreateSalt(): Promise<Uint8Array> {
        const { value } = await Preferences.get({ key: SALT_KEY });

        if (value) {
            return this.base64ToUint8Array(value);
        }

        // Create new salt
        const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
        await Preferences.set({
            key: SALT_KEY,
            value: this.uint8ArrayToBase64(salt)
        });
        return salt;
    }

    /**
     * Derive encryption key from PIN using PBKDF2
     */
    private static async deriveKey(pin: string, salt: Uint8Array): Promise<CryptoKey> {
        const encoder = new TextEncoder();
        const pinBuffer = encoder.encode(pin);

        // Import PIN as key material
        const keyMaterial = await crypto.subtle.importKey(
            'raw',
            pinBuffer,
            'PBKDF2',
            false,
            ['deriveBits', 'deriveKey']
        );

        // Derive actual encryption key
        return crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt as BufferSource,
                iterations: 100000, // High iteration count for security
                hash: 'SHA-256'
            },
            keyMaterial,
            { name: ALGORITHM, length: KEY_LENGTH },
            false,
            ['encrypt', 'decrypt']
        );
    }

    /**
     * Encrypt data
     */
    static async encrypt(data: string): Promise<string> {
        if (!this.encryptionKey) {
            throw new Error('Encryption not initialized. Call initialize() first.');
        }

        const encoder = new TextEncoder();
        const dataBuffer = encoder.encode(data);

        // Generate random IV
        const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

        // Encrypt
        const encryptedBuffer = await crypto.subtle.encrypt(
            {
                name: ALGORITHM,
                iv: iv
            },
            this.encryptionKey,
            dataBuffer
        );

        // Combine IV + encrypted data
        const combined = new Uint8Array(iv.length + encryptedBuffer.byteLength);
        combined.set(iv, 0);
        combined.set(new Uint8Array(encryptedBuffer), iv.length);

        // Return as base64
        return this.uint8ArrayToBase64(combined);
    }

    /**
     * Decrypt data
     */
    static async decrypt(encryptedData: string): Promise<string> {
        if (!this.encryptionKey) {
            throw new Error('Encryption not initialized. Call initialize() first.');
        }

        const decryptedBuffer = await this.decryptToBuffer(this.encryptionKey, encryptedData);

        // Convert to string
        const decoder = new TextDecoder();
        return decoder.decode(decryptedBuffer);
    }

    /**
     * Encrypt file data (ArrayBuffer)
     */
    static async encryptFile(fileData: ArrayBuffer): Promise<string> {
        if (!this.encryptionKey) {
            throw new Error('Encryption not initialized. Call initialize() first.');
        }

        // Generate random IV
        const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

        // Encrypt
        const encryptedBuffer = await crypto.subtle.encrypt(
            {
                name: ALGORITHM,
                iv: iv
            },
            this.encryptionKey,
            fileData
        );

        // Combine IV + encrypted data
        const combined = new Uint8Array(iv.length + encryptedBuffer.byteLength);
        combined.set(iv, 0);
        combined.set(new Uint8Array(encryptedBuffer), iv.length);

        // Return as base64
        return this.uint8ArrayToBase64(combined);
    }

    /**
     * Decrypt file data to ArrayBuffer
     */
    static async decryptFile(encryptedData: string): Promise<ArrayBuffer> {
        if (!this.encryptionKey) {
            throw new Error('Encryption not initialized. Call initialize() first.');
        }

        return this.decryptToBuffer(this.encryptionKey, encryptedData);
    }

    /**
     * Split IV + ciphertext and decrypt. Any failure (not base64, too short,
     * wrong key, changed bytes) becomes one clear error instead of a bare
     * DOMException with no message.
     */
    private static async decryptToBuffer(key: CryptoKey, encryptedData: string): Promise<ArrayBuffer> {
        let combined: Uint8Array;
        try {
            combined = this.base64ToUint8Array(encryptedData);
        } catch {
            throw new Error(DECRYPT_FAILED);
        }
        if (combined.length < IV_LENGTH + TAG_LENGTH) {
            throw new Error(DECRYPT_FAILED);
        }

        // Extract IV and encrypted data
        const iv = combined.slice(0, IV_LENGTH);
        const encryptedBuffer = combined.slice(IV_LENGTH);

        try {
            return await crypto.subtle.decrypt(
                {
                    name: ALGORITHM,
                    iv: iv
                },
                key,
                encryptedBuffer
            );
        } catch {
            throw new Error(DECRYPT_FAILED);
        }
    }

    /**
     * Clear encryption key from memory
     */
    static clearKey(): void {
        this.encryptionKey = null;
    }

    /**
     * Check if encryption is initialized
     */
    static isInitialized(): boolean {
        return this.encryptionKey !== null;
    }

    /**
     * Utility: Convert Uint8Array to base64
     */
    private static uint8ArrayToBase64(bytes: Uint8Array): string {
        const binString = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join('');
        return btoa(binString);
    }

    /**
     * Utility: Convert base64 to Uint8Array
     */
    private static base64ToUint8Array(base64: string): Uint8Array {
        const binString = atob(base64);
        return Uint8Array.from(binString, (char) => char.codePointAt(0)!);
    }
}
