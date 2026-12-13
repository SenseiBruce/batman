import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' } }));

import { buildPaymentReminder } from './paymentReminder';

describe('buildPaymentReminder', () => {
  it('writes a short reminder with the amount and what it was for', () => {
    expect(buildPaymentReminder({ name: 'Asha Rao', amount: 450, note: 'Friday dinner' })).toBe(
      'Hi Asha, a quick reminder about ₹450 for Friday dinner.\nThanks!'
    );
  });

  it('adds a UPI pay link with the amount filled in', () => {
    const text = buildPaymentReminder({
      name: 'Asha',
      amount: 1250.5,
      myUpiId: 'me.test@okbank',
      myName: 'Kai',
    });
    expect(text).toContain('₹1,250.5 for our split.');
    expect(text).toContain('You can pay me on UPI at me.test@okbank, or tap: upi://pay?');
    const link = text.match(/upi:\/\/pay\?\S+/)![0];
    const params = new URLSearchParams(link.split('?')[1]);
    expect(params.get('pa')).toBe('me.test@okbank');
    expect(params.get('pn')).toBe('Kai');
    expect(params.get('am')).toBe('1250.50');
    expect(params.get('cu')).toBe('INR');
  });

  it('leaves the link out when the UPI ID is not valid', () => {
    const text = buildPaymentReminder({ name: 'Asha', amount: 100, myUpiId: 'not an id' });
    expect(text).not.toContain('upi://');
  });
});
