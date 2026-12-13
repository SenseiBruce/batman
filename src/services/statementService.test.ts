import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  findStatementColumns,
  parseStatement,
  parseStatementDate,
  parseStatementRows,
} from './statementService';

// All rows below are made up for tests; none come from a real statement.
const HDFC_HEADER = [
  'Date',
  'Narration',
  'Chq./Ref.No.',
  'Value Dt',
  'Withdrawal Amt.',
  'Deposit Amt.',
  'Closing Balance',
];

const hdfcRows = [
  ['HDFC BANK Ltd.'],
  ['Statement of account'],
  [],
  HDFC_HEADER,
  ['01/08/26', 'UPI-SWIGGY-ABC@okbank-000111', '000111', '01/08/26', '450.00', '', '9,550.00'],
  ['02/08/26', 'NEFT CR-SALARY ACME LTD', '000222', '02/08/26', '', '1,20,000.00', '1,29,550.00'],
  ['', 'Opening balance', '', '', '', '', '10,000.00'],
  ['03/08/26', '', '000333', '03/08/26', '99.00', '', '1,29,451.00'],
  ['**', 'STATEMENT SUMMARY', '', '', '549.00', '1,20,000.00', ''],
];

describe('parseStatementDate', () => {
  it('reads day-first dates in the formats banks use', () => {
    expect(parseStatementDate('01/08/26')).toBe('2026-08-01');
    expect(parseStatementDate('1-8-2026')).toBe('2026-08-01');
    expect(parseStatementDate('01.08.2026')).toBe('2026-08-01');
    expect(parseStatementDate('01-Aug-2026')).toBe('2026-08-01');
    expect(parseStatementDate('01 Aug 26')).toBe('2026-08-01');
    expect(parseStatementDate('2026-08-01')).toBe('2026-08-01');
  });

  it('reads a spreadsheet date cell', () => {
    // 46235 is 2026-08-01 in Excel's date system.
    expect(parseStatementDate(46235)).toBe('2026-08-01');
  });

  it('rejects text, impossible dates and plain numbers', () => {
    expect(parseStatementDate('Opening balance')).toBeNull();
    expect(parseStatementDate('31/02/26')).toBeNull();
    expect(parseStatementDate('')).toBeNull();
    expect(parseStatementDate(450)).toBeNull();
    expect(parseStatementDate(undefined)).toBeNull();
  });
});

describe('findStatementColumns', () => {
  it('finds the HDFC header below the bank letterhead', () => {
    expect(findStatementColumns(hdfcRows)).toEqual({
      headerRow: 3,
      columns: { date: 0, narration: 1, debit: 4, credit: 5 },
    });
  });

  it('finds other banks’ headers and prefers the transaction date over the value date', () => {
    const rows = [
      ['Value Date', 'Txn Date', 'Description', 'Ref No', 'Debit', 'Credit', 'Balance'],
    ];
    expect(findStatementColumns(rows)?.columns).toEqual({
      date: 1,
      narration: 2,
      debit: 4,
      credit: 5,
    });
  });

  it('copes with blank header cells and returns null without a header', () => {
    expect(
      findStatementColumns([
        [undefined, null, 5],
        ['just', 'text'],
      ])
    ).toBeNull();
  });
});

describe('parseStatementRows', () => {
  it('keeps the statement day whatever the time zone', () => {
    const [first] = parseStatementRows(hdfcRows);
    expect(first.date).toBe('2026-08-01T12:00:00.000Z');
    expect(first.date.slice(0, 7)).toBe('2026-08');
    // The local calendar day, as the Transactions screen reads it.
    const local = new Date(first.date);
    expect([local.getFullYear(), local.getMonth() + 1, local.getDate()]).toEqual([2026, 8, 1]);
  });

  it('reads debits, credits, lakh amounts, merchants and categories', () => {
    const txs = parseStatementRows(hdfcRows);
    expect(txs).toHaveLength(3);
    expect(txs[0]).toMatchObject({
      type: 'debit',
      amount: 450,
      merchant: 'SWIGGY',
      category: 'Food & Dining',
      isManual: false,
    });
    expect(txs[1]).toMatchObject({ type: 'credit', amount: 120000 });
    expect(txs[0].id).toMatch(/^stmt-\d+$/);
  });

  it('keeps a row with an empty narration instead of failing the whole file', () => {
    const txs = parseStatementRows(hdfcRows);
    expect(txs[2]).toMatchObject({ amount: 99, merchant: 'Unknown', category: 'Other' });
  });

  it('skips balance and summary lines', () => {
    const txs = parseStatementRows(hdfcRows);
    expect(txs.map((t) => t.rawSms)).not.toContain('Opening balance');
    expect(txs.map((t) => t.rawSms)).not.toContain('STATEMENT SUMMARY');
  });

  it('gives the same id to the same row on every import', () => {
    expect(parseStatementRows(hdfcRows).map((t) => t.id)).toEqual(
      parseStatementRows(hdfcRows).map((t) => t.id)
    );
  });

  it('throws a clear error when no header is found', () => {
    expect(() => parseStatementRows([['hello'], ['world']])).toThrow(/statement headers/);
  });
});

function fileFrom(data: ArrayBuffer | string, name: string): File {
  return new File([data], name);
}

describe('parseStatement', () => {
  it('reads an XLSX file with text dates', async () => {
    const sheet = XLSX.utils.aoa_to_sheet(hdfcRows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Sheet1');
    const data = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const txs = await parseStatement(fileFrom(data, 'statement.xlsx'));
    expect(txs.map((t) => t.date.slice(0, 10))).toEqual(['2026-08-01', '2026-08-02', '2026-08-03']);
  });

  it('reads real date cells in an XLSX file', async () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Txn Date', 'Description', 'Debit', 'Credit'],
      // A date cell: serial 46239 (2026-08-05) shown with a date format.
      [{ t: 'n', v: 46239, z: 'dd/mm/yyyy' }, 'POS-ZQVX MART-PUNE', 1200, ''],
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Sheet1');
    const data = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const [tx] = await parseStatement(fileFrom(data, 'statement.xlsx'));
    expect(tx.date).toBe('2026-08-05T12:00:00.000Z');
    expect(tx).toMatchObject({ amount: 1200, type: 'debit', merchant: 'ZQVX MART' });
  });

  it('reads a CSV with day-first dates without swapping day and month', async () => {
    const csv = [
      'Date,Narration,Withdrawal Amt.,Deposit Amt.',
      '05/08/26,UPI-ZQVX STORE-REF1,"1,250.50",',
      '12/08/2026,IMPS CR-FRIEND,,500',
    ].join('\n');
    const txs = await parseStatement(fileFrom(csv, 'statement.csv'));
    expect(txs.map((t) => t.date.slice(0, 10))).toEqual(['2026-08-05', '2026-08-12']);
    expect(txs[0].amount).toBe(1250.5);
    expect(txs[1]).toMatchObject({ type: 'credit', amount: 500 });
  });
});
