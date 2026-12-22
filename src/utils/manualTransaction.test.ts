import { describe, expect, it } from 'vitest';
import { ManualEntry, NOTE_MAX_LENGTH, buildManualTransaction, cleanNote } from './manualTransaction';
import { localDay } from './localDate';

// 20:15 local time on 10 March 2026, whatever zone the tests run in.
const now = new Date(2026, 2, 10, 20, 15);

const entry = (overrides: Partial<ManualEntry> = {}): ManualEntry => ({
  amount: '240',
  merchant: 'Chai Point',
  category: 'Food & Dining',
  type: 'debit',
  day: '2026-03-10',
  ...overrides,
});

describe('buildManualTransaction', () => {
  it('keeps the current time for an entry dated today', () => {
    const result = buildManualTransaction(entry(), 'id1', now);
    expect(result).toEqual({
      ok: true,
      transaction: {
        id: 'id1',
        amount: 240,
        merchant: 'Chai Point',
        category: 'Food & Dining',
        type: 'debit',
        date: now.toISOString(),
        isManual: true,
      },
    });
  });

  it('stores an earlier day so it stays on that day in every time zone', () => {
    const result = buildManualTransaction(entry({ day: '2026-03-01' }), 'id1', now);
    expect(result.transaction?.date).toBe('2026-03-01T00:00:00.000Z');
    expect(localDay(result.transaction!.date)).toBe('2026-03-01');
  });

  it('records income', () => {
    const result = buildManualTransaction(
      entry({ type: 'credit', merchant: 'Salary', amount: '85000' }),
      'id1',
      now
    );
    expect(result.transaction).toMatchObject({ type: 'credit', amount: 85000 });
  });

  it('trims the merchant and rounds the amount to paise', () => {
    const result = buildManualTransaction(
      entry({ merchant: '  Metro card  ', amount: ' 99.999 ' }),
      'id1',
      now
    );
    expect(result.transaction).toMatchObject({ merchant: 'Metro card', amount: 100 });
  });

  it('accepts an amount written with commas', () => {
    const result = buildManualTransaction(entry({ amount: '1,45,000' }), 'id1', now);
    expect(result.transaction?.amount).toBe(145000);
  });

  it.each(['', '   ', '0', '-50', 'abc', 'Infinity', '1e400'])(
    'rejects the amount %j',
    (amount) => {
      expect(buildManualTransaction(entry({ amount }), 'id1', now)).toEqual({
        ok: false,
        error: 'Enter an amount above zero.',
      });
    }
  );

  it('rejects an empty merchant', () => {
    expect(buildManualTransaction(entry({ merchant: '   ' }), 'id1', now)).toEqual({
      ok: false,
      error: 'Enter a merchant or description.',
    });
  });

  it.each(['', '10-03-2026', '2026-02-30', '2026-13-01', 'yesterday'])(
    'rejects the date %j',
    (day) => {
      expect(buildManualTransaction(entry({ day }), 'id1', now)).toEqual({
        ok: false,
        error: 'Pick a valid date.',
      });
    }
  );

  it('rejects a future date', () => {
    expect(buildManualTransaction(entry({ day: '2026-03-11' }), 'id1', now)).toEqual({
      ok: false,
      error: 'The date cannot be in the future.',
    });
  });

  it('allows a date in an earlier year', () => {
    const result = buildManualTransaction(entry({ day: '2025-12-31' }), 'id1', now);
    expect(result.ok).toBe(true);
  });
});

describe('notes on a manual entry', () => {
  it('keeps a note, tidied', () => {
    const result = buildManualTransaction(entry({ note: ' Lunch\n with  team ' }), 'id1', now);
    expect(result.transaction?.note).toBe('Lunch with team');
  });

  it('stores no note when it is blank', () => {
    const result = buildManualTransaction(entry({ note: '   ' }), 'id1', now);
    expect(result.transaction).not.toHaveProperty('note');
  });

  it('cuts a long note to the longest allowed', () => {
    expect(cleanNote('a'.repeat(NOTE_MAX_LENGTH + 50))).toHaveLength(NOTE_MAX_LENGTH);
    expect(cleanNote(undefined)).toBeUndefined();
  });
});
