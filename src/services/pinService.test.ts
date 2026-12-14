import { beforeEach, describe, expect, it, vi } from 'vitest';

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));

vi.mock('./secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(async (key: string) => (store.has(key) ? structuredClone(store.get(key)) : null)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, structuredClone(value));
    }),
    remove: vi.fn(async (key: string) => {
      store.delete(key);
    }),
  },
}));

import { LOCKOUT_MS, MAX_ATTEMPTS, PinService, isValidPin } from './pinService';

describe('PinService', () => {
  beforeEach(() => store.clear());

  it('accepts only 4 to 6 digits', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('123456')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);
  });

  it('stores a salted hash, never the PIN', async () => {
    await PinService.setPin('2580');
    const saved = JSON.stringify(store.get('app_pin'));
    expect(saved).not.toContain('2580');
    expect(store.get('app_pin')).toMatchObject({ iterations: expect.any(Number) });
    await expect(PinService.hasPin()).resolves.toBe(true);
  });

  it('gives two different hashes for the same PIN', async () => {
    await PinService.setPin('2580');
    const first = store.get('app_pin') as { hash: string };
    await PinService.setPin('2580');
    const second = store.get('app_pin') as { hash: string };
    expect(first.hash).not.toBe(second.hash);
  });

  it('verifies the right PIN and rejects a wrong one', async () => {
    await PinService.setPin('2580');
    await expect(PinService.verifyPin('2580')).resolves.toEqual({ ok: true });
    await expect(PinService.verifyPin('0000')).resolves.toEqual({
      ok: false,
      reason: 'wrong',
      attemptsLeft: MAX_ATTEMPTS - 1,
    });
  });

  it('pauses after too many wrong tries, then allows the right PIN', async () => {
    await PinService.setPin('2580');
    const now = 1_000_000;
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) {
      expect((await PinService.verifyPin('0000', now)).reason).toBe('wrong');
    }
    await expect(PinService.verifyPin('0000', now)).resolves.toEqual({
      ok: false,
      reason: 'locked',
      retryAt: now + LOCKOUT_MS,
    });
    // Even the right PIN waits during the pause.
    expect((await PinService.verifyPin('2580', now + 1000)).reason).toBe('locked');
    await expect(PinService.verifyPin('2580', now + LOCKOUT_MS + 1)).resolves.toEqual({ ok: true });
  });

  it('resets the wrong-try count after a right PIN', async () => {
    await PinService.setPin('2580');
    await PinService.verifyPin('0000');
    await PinService.verifyPin('2580');
    const next = await PinService.verifyPin('0000');
    expect(next).toMatchObject({ reason: 'wrong', attemptsLeft: MAX_ATTEMPTS - 1 });
  });

  it('sets the first PIN without an old one', async () => {
    await expect(PinService.changePin('', '1357')).resolves.toEqual({ ok: true });
    await expect(PinService.verifyPin('1357')).resolves.toEqual({ ok: true });
  });

  it('changes the PIN only when the old one matches', async () => {
    await PinService.setPin('2580');
    expect((await PinService.changePin('1111', '1357')).ok).toBe(false);
    await expect(PinService.verifyPin('2580')).resolves.toEqual({ ok: true });

    await expect(PinService.changePin('2580', '1357')).resolves.toEqual({ ok: true });
    expect((await PinService.verifyPin('2580')).ok).toBe(false);
    await expect(PinService.verifyPin('1357')).resolves.toEqual({ ok: true });
  });

  it('refuses a PIN that is not 4 to 6 digits', async () => {
    await expect(PinService.setPin('12')).rejects.toThrow(/4 to 6 digits/);
  });

  it('reports no PIN when none is set', async () => {
    await expect(PinService.verifyPin('1234')).resolves.toEqual({ ok: false, reason: 'no-pin' });
  });

  it('removes the PIN only with the right PIN', async () => {
    await PinService.setPin('2580');
    expect((await PinService.removePin('0000')).ok).toBe(false);
    await expect(PinService.hasPin()).resolves.toBe(true);
    expect((await PinService.removePin('2580')).ok).toBe(true);
    await expect(PinService.hasPin()).resolves.toBe(false);
  });
});
