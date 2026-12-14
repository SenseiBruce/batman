import { describe, expect, it } from 'vitest';
import { localDay, localMonth, monthStart, shiftMonth } from './localDate';

describe('localDate', () => {
  it('uses the local calendar day, not the UTC one', () => {
    // 00:30 local time on 1 August, whatever the zone the tests run in.
    const justAfterMidnight = new Date(2026, 7, 1, 0, 30);
    expect(localDay(justAfterMidnight)).toBe('2026-08-01');
    expect(localMonth(justAfterMidnight.toISOString())).toBe('2026-08');
    const lateEvening = new Date(2026, 6, 31, 23, 45);
    expect(localMonth(lateEvening.getTime())).toBe('2026-07');
  });

  it('keeps a date stored without a time on its written day', () => {
    expect(localDay('2026-08-01T00:00:00.000Z')).toBe('2026-08-01');
    expect(localDay('2026-08-01')).toBe('2026-08-01');
    expect(localMonth('2026-09-01T00:00:00.000Z')).toBe('2026-09');
  });

  it('returns an empty string for an invalid date', () => {
    expect(localDay('not a date')).toBe('');
    expect(localMonth('')).toBe('');
  });

  it('moves months across year ends without a time zone', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-03', -14)).toBe('2025-01');
    expect(shiftMonth('2026-05', 0)).toBe('2026-05');
  });

  it('starts a month at local midnight on the 1st', () => {
    const d = monthStart('2026-03');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 1, 0]);
  });
});
