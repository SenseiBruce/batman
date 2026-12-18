import { describe, expect, it } from 'vitest';
import type { WishlistItem } from '../types';
import {
  cooldownProgress,
  cooldownRemaining,
  formatCooldown,
  parseWishlistPrice,
} from './wishlistCooldown';

const HOUR = 60 * 60 * 1000;
const ADDED = Date.parse('2026-06-01T10:00:00.000Z');

const item = (over: Partial<WishlistItem> = {}): WishlistItem => ({
  id: 'wish-1',
  name: 'Sneakers',
  amount: 4999,
  dateAdded: new Date(ADDED).toISOString(),
  cooldownHours: 72,
  status: 'locked',
  ...over,
});

describe('parseWishlistPrice', () => {
  it('reads plain and comma-grouped prices', () => {
    expect(parseWishlistPrice('4999')).toBe(4999);
    expect(parseWishlistPrice('1,45,000')).toBe(145000);
    expect(parseWishlistPrice(' 99.50 ')).toBe(99.5);
  });

  it('rejects empty, zero, negative and unreadable prices', () => {
    for (const text of ['', '0', '-10', 'abc', '10abc']) {
      expect(parseWishlistPrice(text)).toBeNull();
    }
  });
});

describe('cooldownRemaining', () => {
  it('counts down from the cooldown length', () => {
    expect(cooldownRemaining(item(), ADDED)).toBe(72 * HOUR);
    expect(cooldownRemaining(item(), ADDED + 70 * HOUR)).toBe(2 * HOUR);
  });

  it('is 0 once the cooldown is over, or for items that are not locked', () => {
    expect(cooldownRemaining(item(), ADDED + 80 * HOUR)).toBe(0);
    expect(cooldownRemaining(item({ status: 'unlocked' }), ADDED)).toBe(0);
  });

  it('is 0 for an unreadable date or cooldown instead of NaN', () => {
    expect(cooldownRemaining(item({ dateAdded: 'later' }), ADDED)).toBe(0);
    expect(cooldownRemaining(item({ cooldownHours: 0 }), ADDED)).toBe(0);
  });
});

describe('cooldownProgress', () => {
  it('is the share of the cooldown that has passed', () => {
    expect(cooldownProgress(item(), ADDED)).toBe(0);
    expect(cooldownProgress(item(), ADDED + 36 * HOUR)).toBe(50);
    expect(cooldownProgress(item(), ADDED + 100 * HOUR)).toBe(100);
    expect(cooldownProgress(item({ cooldownHours: 0 }), ADDED)).toBe(100);
  });
});

describe('formatCooldown', () => {
  it('uses days for long waits and minutes for short ones', () => {
    expect(formatCooldown(72 * HOUR)).toBe('3d 0h');
    expect(formatCooldown(29 * HOUR + 59 * 60000)).toBe('1d 5h');
    expect(formatCooldown(5 * HOUR + 12 * 60000)).toBe('5h 12m');
    expect(formatCooldown(12 * 60000 + 30000)).toBe('12m');
    expect(formatCooldown(20000)).toBe('under a minute');
  });
});
