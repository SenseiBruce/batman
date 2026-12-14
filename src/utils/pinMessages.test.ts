import { describe, expect, it } from 'vitest';
import { pinErrorMessage } from './pinMessages';

describe('pinErrorMessage', () => {
  it('counts down the seconds of a pause', () => {
    expect(pinErrorMessage({ ok: false, reason: 'locked', retryAt: 31_000 }, 1_500)).toBe(
      'Too many wrong tries. Try again in 30 seconds.'
    );
  });

  it('says how many tries are left', () => {
    expect(pinErrorMessage({ ok: false, reason: 'wrong', attemptsLeft: 2 })).toBe(
      'Wrong PIN. 2 tries left before a short pause.'
    );
    expect(pinErrorMessage({ ok: false, reason: 'wrong', attemptsLeft: 1 })).toBe(
      'Wrong PIN. 1 try left before a short pause.'
    );
  });

  it('is empty for a right PIN', () => {
    expect(pinErrorMessage({ ok: true })).toBe('');
  });
});
