import { describe, expect, it } from 'vitest';
import type { Transaction } from '../types';
import { buildTransactionsCsv, csvCell, exportFilename } from './export';

// Made-up transactions.
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't1',
  amount: 250,
  type: 'debit',
  category: 'Food',
  merchant: 'Cafe Example',
  date: new Date(2026, 7, 3, 1, 15).toISOString(),
  isManual: true,
  ...over,
});

describe('csvCell', () => {
  it('quotes text and doubles quotes inside it', () => {
    expect(csvCell('Say "hi", ok')).toBe('"Say ""hi"", ok"');
  });

  it('stops text from running as a spreadsheet formula', () => {
    expect(csvCell('=HYPERLINK("http://example.invalid")')).toBe(
      '"\'=HYPERLINK(""http://example.invalid"")"'
    );
    expect(csvCell('+91 test')).toBe('"\'+91 test"');
    expect(csvCell('@sum')).toBe('"\'@sum"');
    expect(csvCell('-5')).toBe('"\'-5"');
  });

  it('leaves numbers alone, even negative ones', () => {
    expect(csvCell(-12.5)).toBe('"-12.5"');
  });
});

describe('buildTransactionsCsv', () => {
  it('writes local date and time, two-decimal amounts and a byte-order mark', () => {
    const csv = buildTransactionsCsv([tx({ rawSms: 'Line one\nLine two' })]);
    expect(csv.startsWith('﻿"Date","Time","Merchant"')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toBe(
      '"2026-08-03","01:15","Cafe Example","Food","250","debit","Line one\nLine two",""'
    );
  });

  it('keeps a date-only SMS on its written day with no made-up time', () => {
    const csv = buildTransactionsCsv([tx({ date: '2026-08-03T00:00:00.000Z' })]);
    expect(csv).toContain('"2026-08-03","","Cafe Example"');
  });

  it('keeps a negative amount as a number', () => {
    const csv = buildTransactionsCsv([tx({ amount: -40 })]);
    expect(csv).toContain('"Food","-40","debit"');
  });

  it('neutralises a merchant name that looks like a formula', () => {
    const csv = buildTransactionsCsv([tx({ merchant: '=1+1' })]);
    expect(csv).toContain('"\'=1+1"');
  });
});

describe('exportFilename', () => {
  it('uses the local date', () => {
    expect(exportFilename(new Date(2026, 0, 9, 0, 30))).toBe('transactions_2026-01-09.csv');
  });
});

describe('note column', () => {
  it('adds the note in its own last column', () => {
    const csv = buildTransactionsCsv([tx({ note: 'Team lunch' })]);
    const [header, row] = csv.slice(1).split('\r\n');
    expect(header.endsWith('"Description","Note"')).toBe(true);
    expect(row.endsWith('"","Team lunch"')).toBe(true);
  });
});
