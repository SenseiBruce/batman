import { describe, expect, it } from 'vitest';
import { Transaction } from '../types';
import { applyTransactionEdit, entryFromTransaction } from './transactionEdit';
import { localDay } from './localDate';

// 20:15 local time on 10 March 2026, whatever zone the tests run in.
const now = new Date(2026, 2, 10, 20, 15);

const smsTx: Transaction = {
  id: 'sms1',
  amount: 412.5,
  type: 'debit',
  category: 'Other',
  merchant: 'ZOMATO LTD',
  // 14:32 local time on 8 March 2026
  date: new Date(2026, 2, 8, 14, 32).toISOString(),
  isManual: false,
  rawSms: 'Rs 412.50 debited from a/c XX1234 to ZOMATO LTD',
  accountId: 'acc1',
};

describe('entryFromTransaction', () => {
  it('fills the form with the saved values and the local day', () => {
    expect(entryFromTransaction(smsTx)).toEqual({
      amount: '412.5',
      merchant: 'ZOMATO LTD',
      category: 'Other',
      type: 'debit',
      day: '2026-03-08',
      notCounted: false,
      note: '',
    });
  });

  it('fills in a saved note', () => {
    expect(entryFromTransaction({ ...smsTx, note: 'Dinner with team' }).note).toBe(
      'Dinner with team'
    );
  });

  it('reads a date stored without a time as that day', () => {
    expect(entryFromTransaction({ ...smsTx, date: '2026-03-01T00:00:00.000Z' }).day).toBe(
      '2026-03-01'
    );
  });
});

describe('applyTransactionEdit', () => {
  it('changes amount, merchant, type and category and keeps everything else', () => {
    const result = applyTransactionEdit(
      smsTx,
      {
        amount: '1,250',
        merchant: '  Zomato  ',
        category: 'Food & Dining',
        type: 'credit',
        day: '2026-03-08',
        notCounted: false,
      },
      now
    );
    expect(result).toEqual({
      ok: true,
      changed: true,
      transaction: {
        ...smsTx,
        amount: 1250,
        merchant: 'Zomato',
        category: 'Food & Dining',
        type: 'credit',
      },
    });
  });

  it('keeps the stored date and time when the day is not changed', () => {
    const result = applyTransactionEdit(smsTx, { ...entryFromTransaction(smsTx), amount: '400' }, now);
    expect(result.ok && result.transaction.date).toBe(smsTx.date);
  });

  it('reports no change when nothing was edited', () => {
    const result = applyTransactionEdit(smsTx, entryFromTransaction(smsTx), now);
    expect(result).toEqual({ ok: true, changed: false, transaction: smsTx });
  });

  it('moves a timed transaction to another day and keeps its time of day', () => {
    const result = applyTransactionEdit(smsTx, { ...entryFromTransaction(smsTx), day: '2026-03-05' }, now);
    expect(result.ok).toBe(true);
    const moved = new Date(result.transaction!.date);
    expect(localDay(moved)).toBe('2026-03-05');
    expect(moved.getHours()).toBe(14);
    expect(moved.getMinutes()).toBe(32);
  });

  it('never moves a transaction to a time later than now', () => {
    const late = { ...smsTx, date: new Date(2026, 2, 8, 23, 30).toISOString() };
    const result = applyTransactionEdit(late, { ...entryFromTransaction(late), day: '2026-03-10' }, now);
    expect(result.ok && result.transaction.date).toBe(now.toISOString());
  });

  it('keeps a date with no time without one on its new day', () => {
    const dateOnly = { ...smsTx, date: '2026-03-01T00:00:00.000Z' };
    const result = applyTransactionEdit(
      dateOnly,
      { ...entryFromTransaction(dateOnly), day: '2026-02-28' },
      now
    );
    expect(result.ok && result.transaction.date).toBe('2026-02-28T00:00:00.000Z');
  });

  it('refuses a future day', () => {
    const result = applyTransactionEdit(smsTx, { ...entryFromTransaction(smsTx), day: '2026-03-11' }, now);
    expect(result).toEqual({ ok: false, error: 'The date cannot be in the future.' });
  });

  it('refuses a zero, negative or unreadable amount', () => {
    for (const amount of ['0', '-5', 'abc', '']) {
      const result = applyTransactionEdit(smsTx, { ...entryFromTransaction(smsTx), amount }, now);
      expect(result).toEqual({ ok: false, error: 'Enter an amount above zero.' });
    }
  });

  it('refuses a blank merchant', () => {
    const result = applyTransactionEdit(smsTx, { ...entryFromTransaction(smsTx), merchant: '   ' }, now);
    expect(result).toEqual({ ok: false, error: 'Enter a merchant or description.' });
  });

  it('still lets a transaction dated after today be fixed when its day is left alone', () => {
    const future = { ...smsTx, date: '2026-03-20T00:00:00.000Z' };
    const result = applyTransactionEdit(future, { ...entryFromTransaction(future), amount: '10' }, now);
    expect(result.ok && result.transaction).toEqual({ ...future, amount: 10 });
  });

  it('marks a transaction as not spending or income, and back', () => {
    const marked = applyTransactionEdit(
      smsTx,
      { ...entryFromTransaction(smsTx), notCounted: true },
      now
    );
    expect(marked).toEqual({ ok: true, changed: true, transaction: { ...smsTx, isTransfer: true } });
    expect(entryFromTransaction(marked.transaction!).notCounted).toBe(true);

    const unmarked = applyTransactionEdit(
      marked.transaction!,
      { ...entryFromTransaction(marked.transaction!), notCounted: false },
      now
    );
    expect(unmarked).toEqual({ ok: true, changed: true, transaction: smsTx });
  });

  it('treats an explicit false the same as no mark', () => {
    const plain = { ...smsTx, isTransfer: false };
    const result = applyTransactionEdit(plain, entryFromTransaction(plain), now);
    expect(result.changed).toBe(false);
  });

  it('adds, changes and removes a note', () => {
    const added = applyTransactionEdit(
      smsTx,
      { ...entryFromTransaction(smsTx), note: '  Dinner   with team ' },
      now
    );
    expect(added.changed).toBe(true);
    expect(added.transaction?.note).toBe('Dinner with team');

    const withNote = added.transaction!;
    const same = applyTransactionEdit(withNote, entryFromTransaction(withNote), now);
    expect(same.changed).toBe(false);

    const removed = applyTransactionEdit(withNote, { ...entryFromTransaction(withNote), note: '  ' }, now);
    expect(removed.changed).toBe(true);
    expect(removed.transaction).not.toHaveProperty('note');
  });
});
