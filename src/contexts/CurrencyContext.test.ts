import { describe, expect, it } from 'vitest';
import { formatMoney } from './CurrencyContext';

describe('formatMoney', () => {
  it('writes each currency with its own sign and grouping', () => {
    expect(formatMoney(150000, 'INR')).toBe('₹1,50,000');
    expect(formatMoney(150000, 'USD')).toBe('$150,000');
    expect(formatMoney(1250, 'GBP')).toBe('£1,250');
  });

  it('rounds to whole units unless decimals are asked for', () => {
    expect(formatMoney(120.5, 'INR')).toBe('₹121');
    expect(formatMoney(120.5, 'INR', 2)).toBe('₹120.5');
    expect(formatMoney(120, 'INR', 2)).toBe('₹120');
    expect(formatMoney(0.01, 'USD', 2)).toBe('$0.01');
  });

  it('treats a missing amount as zero and an unknown code as rupees', () => {
    expect(formatMoney(Number.NaN, 'USD')).toBe('$0');
    expect(formatMoney(10, 'XYZ' as never)).toBe('₹10');
  });
});
