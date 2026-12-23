import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' } }));

import { UpiService } from './upiService';

describe('UpiService', () => {
  it('builds a upi:// link with payee, amount and note', () => {
    const link = UpiService.generateUpiLink(99.5, 'Kai', 'kai@okbank', 'Lunch');
    const params = new URLSearchParams(link.replace('upi://pay?', ''));
    expect(link.startsWith('upi://pay?')).toBe(true);
    expect(Object.fromEntries(params)).toEqual({
      pa: 'kai@okbank',
      pn: 'Kai',
      am: '99.50',
      cu: 'INR',
      tn: 'Lunch',
    });
  });

  it('leaves out an empty payee instead of sending pa=', () => {
    const link = UpiService.generateUpiLink(10, 'Kai');
    expect(link).not.toContain('pa=');
    expect(link).toContain('tn=Split%20expense%20settlement');
    expect(UpiService.generateUpiLink(10, 'A + B')).toContain('pn=A%20%2B%20B');
  });

  it('accepts UPI IDs and rejects other text', () => {
    expect(UpiService.isValidUpiId('kai.r-1@okbank')).toBe(true);
    expect(UpiService.isValidUpiId(' 9876543210@ybl ')).toBe(true);
    expect(UpiService.isValidUpiId('kai')).toBe(false);
    expect(UpiService.isValidUpiId('kai@')).toBe(false);
    expect(UpiService.isValidUpiId('k@1bank')).toBe(false);
    expect(UpiService.isValidUpiId('kai r@okbank')).toBe(false);
  });

  it('builds app-specific links', () => {
    expect(UpiService.generateAppSpecificLink('phonepe', 5, 'Kai', 'kai@okbank')).toMatch(
      /^phonepe:\/\/pay\?pa=kai%40okbank/
    );
  });
});
