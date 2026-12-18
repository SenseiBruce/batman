// @vitest-environment node
// Web Crypto in Node only accepts ArrayBuffers from its own realm, and jsdom
// swaps in its own typed arrays; the service needs no DOM, so run in Node.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { prefs } = vi.hoisted(() => ({ prefs: new Map<string, string>() }));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: prefs.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      prefs.set(key, value);
    }),
  },
}));

import { Preferences } from '@capacitor/preferences';
import { EncryptionService } from './encryptionService';

const IV_LENGTH = 12;
const TAG_LENGTH = 16;

const decode = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/** Simulate an app restart: the key is gone, the stored salt stays. */
async function restartWith(pin: string) {
  EncryptionService.clearKey();
  await EncryptionService.initialize(pin);
}

describe('EncryptionService', () => {
  beforeEach(() => {
    prefs.clear();
    vi.mocked(Preferences.set).mockClear();
    EncryptionService.clearKey();
  });

  afterEach(() => {
    EncryptionService.clearKey();
  });

  describe('before initialize', () => {
    it('reports not initialized', () => {
      expect(EncryptionService.isInitialized()).toBe(false);
    });

    it('refuses to encrypt or decrypt without a key', async () => {
      await expect(EncryptionService.encrypt('hello')).rejects.toThrow(/not initialized/);
      await expect(EncryptionService.decrypt('aGVsbG8=')).rejects.toThrow(/not initialized/);
      await expect(EncryptionService.encryptFile(new ArrayBuffer(4))).rejects.toThrow(
        /not initialized/
      );
      await expect(EncryptionService.decryptFile('aGVsbG8=')).rejects.toThrow(/not initialized/);
    });

    it('refuses an empty PIN', async () => {
      await expect(EncryptionService.initialize('')).rejects.toThrow(/PIN/);
      expect(EncryptionService.isInitialized()).toBe(false);
      expect(prefs.size).toBe(0);
    });
  });

  describe('salt', () => {
    it('creates one random 16-byte salt and keeps it, never the PIN', async () => {
      await EncryptionService.initialize('2580');
      const salt = prefs.get('encryption_salt');
      expect(salt).toBeDefined();
      expect(decode(salt!)).toHaveLength(16);
      expect([...prefs.values()].join()).not.toContain('2580');

      await restartWith('2580');
      expect(prefs.get('encryption_salt')).toBe(salt);
      expect(Preferences.set).toHaveBeenCalledTimes(1);
    });

    it('makes only one salt when two set-ups run at the same time', async () => {
      await Promise.all([
        EncryptionService.initialize('2580'),
        EncryptionService.initialize('2580'),
      ]);
      expect(Preferences.set).toHaveBeenCalledTimes(1);

      const sealed = await EncryptionService.encrypt('rent 15000');
      await restartWith('2580');
      await expect(EncryptionService.decrypt(sealed)).resolves.toBe('rent 15000');
    });

    it('reads the salt again after a set-up finishes', async () => {
      await EncryptionService.initialize('2580');
      prefs.set('encryption_salt', encode(new Uint8Array(16).fill(7)));
      const sealed = await EncryptionService.encrypt('x');

      await restartWith('2580');
      await expect(EncryptionService.decrypt(sealed)).rejects.toThrow(/Could not decrypt/);
    });
  });

  describe('text', () => {
    beforeEach(async () => {
      await EncryptionService.initialize('2580');
    });

    it('is initialized after set-up and not after clearKey', () => {
      expect(EncryptionService.isInitialized()).toBe(true);
      EncryptionService.clearKey();
      expect(EncryptionService.isInitialized()).toBe(false);
    });

    it.each([
      ['plain text', 'Coffee at Blue Tokai 240'],
      ['empty text', ''],
      ['rupee sign and emoji', '₹1,45,000 for rent 🏠'],
      ['Devanagari', 'किराया और बिजली'],
      ['JSON', JSON.stringify([{ id: 'tx1', amount: 412.5, type: 'debit' }])],
      ['long text', 'a'.repeat(100_000)],
    ])('round-trips %s', async (_label, text) => {
      const sealed = await EncryptionService.encrypt(text);
      await expect(EncryptionService.decrypt(sealed)).resolves.toBe(text);
    });

    it('outputs base64 of IV + ciphertext + tag, without the plain text', async () => {
      const text = 'Salary credited 85000';
      const sealed = await EncryptionService.encrypt(text);
      expect(sealed).toMatch(/^[A-Za-z0-9+/]+=*$/);
      expect(sealed).not.toContain('Salary');
      const bytes = decode(sealed);
      expect(bytes).toHaveLength(IV_LENGTH + new TextEncoder().encode(text).length + TAG_LENGTH);
      expect(new TextDecoder().decode(bytes)).not.toContain('Salary');
    });

    it('uses a fresh IV each time, so the same text never looks the same', async () => {
      const first = await EncryptionService.encrypt('same');
      const second = await EncryptionService.encrypt('same');
      expect(first).not.toBe(second);
      expect(decode(first).slice(0, IV_LENGTH)).not.toEqual(decode(second).slice(0, IV_LENGTH));
    });

    it('decrypts after a restart with the same PIN', async () => {
      const sealed = await EncryptionService.encrypt('goal: new phone');
      await restartWith('2580');
      await expect(EncryptionService.decrypt(sealed)).resolves.toBe('goal: new phone');
    });

    it('fails clearly with the wrong PIN', async () => {
      const sealed = await EncryptionService.encrypt('secret');
      await restartWith('0000');
      await expect(EncryptionService.decrypt(sealed)).rejects.toThrow(
        'Could not decrypt: wrong PIN or damaged data.'
      );
    });

    it('fails clearly on a new install with a different salt', async () => {
      const sealed = await EncryptionService.encrypt('secret');
      prefs.clear();
      await restartWith('2580');
      await expect(EncryptionService.decrypt(sealed)).rejects.toThrow(/Could not decrypt/);
    });

    it('detects a changed byte in the ciphertext, the tag or the IV', async () => {
      const sealed = decode(await EncryptionService.encrypt('balance 9000'));
      for (const index of [0, IV_LENGTH, sealed.length - 1]) {
        const changed = sealed.slice();
        changed[index] ^= 0x01;
        await expect(EncryptionService.decrypt(encode(changed))).rejects.toThrow(
          /Could not decrypt/
        );
      }
    });

    it('detects cut-off data', async () => {
      const sealed = decode(await EncryptionService.encrypt('balance 9000'));
      await expect(EncryptionService.decrypt(encode(sealed.slice(0, -1)))).rejects.toThrow(
        /Could not decrypt/
      );
    });

    it.each([
      ['empty text', ''],
      ['not base64', 'not base64!!'],
      ['shorter than IV and tag', encode(new Uint8Array(IV_LENGTH + TAG_LENGTH - 1))],
    ])('rejects %s with a clear error', async (_label, input) => {
      await expect(EncryptionService.decrypt(input)).rejects.toThrow(/Could not decrypt/);
      await expect(EncryptionService.decryptFile(input)).rejects.toThrow(/Could not decrypt/);
    });
  });

  describe('files', () => {
    beforeEach(async () => {
      await EncryptionService.initialize('2580');
    });

    it('round-trips every byte value', async () => {
      const bytes = new Uint8Array(512).map((_, i) => i % 256);
      const sealed = await EncryptionService.encryptFile(bytes.buffer as ArrayBuffer);
      const opened = await EncryptionService.decryptFile(sealed);
      expect(new Uint8Array(opened)).toEqual(bytes);
    });

    it('round-trips an empty file', async () => {
      const sealed = await EncryptionService.encryptFile(new ArrayBuffer(0));
      const opened = await EncryptionService.decryptFile(sealed);
      expect(opened.byteLength).toBe(0);
    });

    it('can read text sealed as a file and the other way round', async () => {
      const asFile = await EncryptionService.encryptFile(
        new TextEncoder().encode('hi').buffer as ArrayBuffer
      );
      await expect(EncryptionService.decrypt(asFile)).resolves.toBe('hi');

      const asText = await EncryptionService.encrypt('hi');
      const opened = await EncryptionService.decryptFile(asText);
      expect(new TextDecoder().decode(opened)).toBe('hi');
    });

    it('fails clearly with the wrong PIN', async () => {
      const bytes = new Uint8Array([1, 2, 3]);
      const sealed = await EncryptionService.encryptFile(bytes.buffer as ArrayBuffer);
      await restartWith('9999');
      await expect(EncryptionService.decryptFile(sealed)).rejects.toThrow(/Could not decrypt/);
    });
  });
});
