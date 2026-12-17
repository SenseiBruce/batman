import { describe, expect, it } from 'vitest';
import { countPlainFallbackKeys, describeEncryption } from './encryptionStatus';

describe('describeEncryption', () => {
  it('says data is not encrypted in the browser', () => {
    const s = describeEncryption('web', 0);
    expect(s.state).toBe('off');
    expect(s.label).toBe('Off');
    expect(s.detail).toMatch(/without encryption/);
  });

  it('ignores plain keys in the browser, where everything is plain', () => {
    expect(describeEncryption('web', 7).state).toBe('off');
  });

  it('names the Android Keystore when nothing fell back to plain storage', () => {
    const s = describeEncryption('android', 0);
    expect(s.state).toBe('on');
    expect(s.label).toBe('On');
    expect(s.detail).toMatch(/Android Keystore/);
    expect(s.detail).toMatch(/Split bills/);
  });

  it('names the iOS Keychain on iPhone', () => {
    expect(describeEncryption('ios', 0).detail).toMatch(/iOS Keychain/);
  });

  it('reports partial encryption when some items are kept in plain storage', () => {
    const one = describeEncryption('android', 1);
    expect(one.state).toBe('partial');
    expect(one.detail).toMatch(/^1 item could not be saved .* is kept unencrypted/);
    expect(describeEncryption('android', 3).detail).toMatch(/^3 items .* are kept unencrypted/);
  });
});

describe('describeEncryption when storage could not be checked', () => {
  it('does not claim encryption', () => {
    const s = describeEncryption('android', null);
    expect(s.state).toBe('unknown');
    expect(s.label).toBe('Unknown');
  });
});

describe('countPlainFallbackKeys', () => {
  it('counts only the secure storage fallback keys', () => {
    expect(countPlainFallbackKeys(['secure_transactions', 'splitExpenses', 'secure_categories', 'friends'])).toBe(2);
    expect(countPlainFallbackKeys([])).toBe(0);
  });

  it('counts an item once when it has both kinds of plain copy', () => {
    expect(
      countPlainFallbackKeys(['secure_transactions', 'secure_fallback:transactions', 'secure_fallback:goals'])
    ).toBe(2);
  });
});
