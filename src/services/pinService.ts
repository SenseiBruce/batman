import { SecureStorageService } from './secureStorageService';

/**
 * App PIN, kept as a salted PBKDF2-SHA256 hash in secure storage.
 * The PIN itself is never stored. After MAX_ATTEMPTS wrong tries in a row,
 * PIN entry is paused for LOCKOUT_MS.
 */
const PIN_KEY = 'app_pin';
const ATTEMPTS_KEY = 'app_pin_attempts';
const ITERATIONS = 150_000;
export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
export const MAX_ATTEMPTS = 5;
export const LOCKOUT_MS = 30_000;

interface StoredPin {
  salt: string;
  hash: string;
  iterations: number;
}

interface Attempts {
  failures: number;
  lockedUntil: number;
}

export type PinCheck =
  | { ok: true; reason?: undefined; retryAt?: undefined; attemptsLeft?: undefined }
  | { ok: false; reason: 'wrong'; attemptsLeft: number; retryAt?: undefined }
  | { ok: false; reason: 'locked'; retryAt: number; attemptsLeft?: undefined }
  | { ok: false; reason: 'no-pin'; retryAt?: undefined; attemptsLeft?: undefined };

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function hashPin(pin: string, salt: Uint8Array, iterations: number): Promise<string> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    material,
    256
  );
  return toBase64(new Uint8Array(bits));
}

/** Compare without stopping at the first different character. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_MIN_LENGTH},${PIN_MAX_LENGTH}}$`).test(pin);
}

async function readAttempts(): Promise<Attempts> {
  const saved = await SecureStorageService.get<Attempts>(ATTEMPTS_KEY);
  return saved && typeof saved.failures === 'number' ? saved : { failures: 0, lockedUntil: 0 };
}

export class PinService {
  static async hasPin(): Promise<boolean> {
    return !!(await SecureStorageService.get<StoredPin>(PIN_KEY));
  }

  /** Save a PIN. Replaces any PIN already set, so callers check the old one first. */
  static async setPin(pin: string): Promise<void> {
    if (!isValidPin(pin)) {
      throw new Error(`PIN must be ${PIN_MIN_LENGTH} to ${PIN_MAX_LENGTH} digits`);
    }
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const stored: StoredPin = {
      salt: toBase64(salt),
      hash: await hashPin(pin, salt, ITERATIONS),
      iterations: ITERATIONS,
    };
    await SecureStorageService.set(PIN_KEY, stored);
    await SecureStorageService.remove(ATTEMPTS_KEY);
  }

  /** Check a PIN, counting wrong tries and pausing after too many. */
  static async verifyPin(pin: string, now: number = Date.now()): Promise<PinCheck> {
    const stored = await SecureStorageService.get<StoredPin>(PIN_KEY);
    if (!stored) return { ok: false, reason: 'no-pin' };

    const attempts = await readAttempts();
    if (attempts.lockedUntil > now)
      return { ok: false, reason: 'locked', retryAt: attempts.lockedUntil };

    const hash = await hashPin(pin, fromBase64(stored.salt), stored.iterations || ITERATIONS);
    if (sameText(hash, stored.hash)) {
      if (attempts.failures > 0) await SecureStorageService.remove(ATTEMPTS_KEY);
      return { ok: true };
    }

    const failures = attempts.failures + 1;
    if (failures >= MAX_ATTEMPTS) {
      const lockedUntil = now + LOCKOUT_MS;
      await SecureStorageService.set(ATTEMPTS_KEY, { failures: 0, lockedUntil });
      return { ok: false, reason: 'locked', retryAt: lockedUntil };
    }
    await SecureStorageService.set(ATTEMPTS_KEY, { failures, lockedUntil: 0 });
    return { ok: false, reason: 'wrong', attemptsLeft: MAX_ATTEMPTS - failures };
  }

  /**
   * Change the PIN. With no PIN set yet, `oldPin` is ignored and the new PIN
   * is saved. Otherwise the old PIN must match.
   */
  static async changePin(oldPin: string, newPin: string): Promise<PinCheck> {
    if (await this.hasPin()) {
      const check = await this.verifyPin(oldPin);
      if (!check.ok) return check;
    }
    await this.setPin(newPin);
    return { ok: true };
  }

  /** Remove the PIN after checking it. */
  static async removePin(pin: string): Promise<PinCheck> {
    const check = await this.verifyPin(pin);
    if (check.ok) await SecureStorageService.remove(PIN_KEY);
    return check;
  }
}
