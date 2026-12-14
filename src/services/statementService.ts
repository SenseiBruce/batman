import * as XLSX from 'xlsx';
import { Transaction } from '../types';
import { CATEGORY_KEYWORDS } from '../constants';

type Cell = unknown;
type Row = Cell[];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const text = (cell: Cell): string =>
  cell === null || cell === undefined ? '' : String(cell).trim();

interface Columns {
  date: number;
  narration: number;
  debit: number;
  credit: number;
}

/**
 * Find the statement's header row and the columns we need. Works for HDFC
 * ("Date", "Narration", "Withdrawal Amt.", "Deposit Amt.") and the common
 * variants other banks use ("Txn Date", "Description", "Particulars",
 * "Debit", "Credit", "Withdrawals", "Deposits").
 */
export function findStatementColumns(rows: Row[]): { headerRow: number; columns: Columns } | null {
  for (let i = 0; i < rows.length; i++) {
    const headers = (rows[i] || []).map((c) => text(c).toLowerCase());
    const find = (test: (h: string) => boolean) => headers.findIndex(test);

    // Prefer the transaction date over the value date when both are present.
    let date = find((h) => /\b(txn|tran|transaction)\b.*date|^date$/.test(h));
    if (date === -1) date = find((h) => h.includes('date') && !h.includes('value'));
    if (date === -1) date = find((h) => h.includes('date'));
    const narration = find((h) => /narration|description|particulars|remarks|details/.test(h));
    const debit = find((h) => /withdrawal|debit|^dr\.?$/.test(h));
    const credit = find((h) => /deposit|credit|^cr\.?$/.test(h));

    if (date !== -1 && narration !== -1 && (debit !== -1 || credit !== -1)) {
      return { headerRow: i, columns: { date, narration, debit, credit } };
    }
  }
  return null;
}

function toYmd(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const fullYear = year < 100 ? 2000 + year : year;
  if (month < 1 || month > 12 || day < 1) return null;
  const check = new Date(Date.UTC(fullYear, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null; // e.g. 31-02
  return `${fullYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Read a statement date. Indian statements write the day first:
 * 05/08/26, 05-08-2026, 05-Aug-2026, 05 Aug 26, or 2026-08-05.
 * A spreadsheet date cell (a serial number) is read as a calendar date too.
 * Returns YYYY-MM-DD, or null when the cell is not a date.
 */
export function parseStatementDate(cell: Cell): string | null {
  if (typeof cell === 'number') {
    // Spreadsheet serial dates for 1990-2100 sit roughly between 32874 and 73415.
    if (cell < 20000 || cell > 80000) return null;
    const parsed = XLSX.SSF.parse_date_code(cell);
    return parsed ? toYmd(parsed.y, parsed.m, parsed.d) : null;
  }
  const value = text(cell);
  if (!value) return null;

  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return toYmd(+iso[1], +iso[2], +iso[3]);

  const named = value.match(/^(\d{1,2})[-/ ]([a-z]{3})[a-z]*[-/ ,]+(\d{2,4})$/i);
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase()) + 1;
    return month ? toYmd(+named[3], month, +named[1]) : null;
  }

  const numeric = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (numeric) return toYmd(+numeric[3], +numeric[2], +numeric[1]);
  return null;
}

function parseAmount(cell: Cell): number {
  if (typeof cell === 'number') return Number.isFinite(cell) ? Math.abs(cell) : 0;
  const cleaned = text(cell)
    .replace(/,/g, '')
    .replace(/[^\d.-]/g, '');
  const amount = parseFloat(cleaned);
  return Number.isFinite(amount) ? Math.abs(amount) : 0;
}

function hashId(input: string): string {
  let hash = 0;
  for (let j = 0; j < input.length; j++) {
    hash = (hash << 5) - hash + input.charCodeAt(j);
    hash = hash & hash;
  }
  return `stmt-${Math.abs(hash)}`;
}

function guessCategory(narration: string): string {
  const lower = narration.toLowerCase();
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((k) => lower.includes(k))) return cat;
  }
  return 'Other';
}

function cleanMerchant(narration: string): string {
  // Often "UPI-MERCHANT-REF" or "POS-MERCHANT-CITY": keep the second part.
  const parts = narration.split('-').map((p) => p.trim());
  if (parts.length > 1 && parts[1]) return parts[1];
  return narration.trim();
}

/**
 * Turn the rows of a statement sheet into transactions.
 * `rawRows` holds the same sheet with raw cell values, so a real date cell is
 * read as a date rather than as its display text. Rows that are not
 * transactions (opening balance lines, totals, blank rows) are skipped.
 */
export function parseStatementRows(rows: Row[], rawRows: Row[] = rows): Transaction[] {
  const found = findStatementColumns(rows);
  if (!found) {
    throw new Error('Could not find statement headers. Please check the file format.');
  }
  const { headerRow, columns } = found;
  const transactions: Transaction[] = [];

  for (let i = headerRow + 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const rawRow = rawRows[i] || row;

    const day = parseStatementDate(rawRow[columns.date]) ?? parseStatementDate(row[columns.date]);
    if (!day) continue;

    const debit = columns.debit === -1 ? 0 : parseAmount(row[columns.debit]);
    const credit = columns.credit === -1 ? 0 : parseAmount(row[columns.credit]);
    if (debit === 0 && credit === 0) continue;

    const type: Transaction['type'] = debit > 0 ? 'debit' : 'credit';
    const amount = debit > 0 ? debit : credit;
    const narration = text(row[columns.narration]);
    // Noon UTC of the statement day. Both ways the app reads a date give the
    // statement day: the first ten characters (calendar, trends, duplicates)
    // and the local date (Transactions), in every zone from UTC-11 to UTC+11.
    const date = `${day}T12:00:00.000Z`;

    transactions.push({
      id: hashId(`${date}|${narration}|${amount}|${type}`),
      date,
      amount,
      type,
      category: guessCategory(narration),
      merchant: cleanMerchant(narration) || 'Unknown',
      isManual: false,
      rawSms: narration, // keep the narration for reference
    });
  }

  return transactions;
}

/**
 * Parse a bank statement file (XLS, XLSX or CSV) and extract transactions.
 * File data is processed in memory and not kept after parsing.
 */
export const parseStatement = async (file: File): Promise<Transaction[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        // raw: keep CSV text as written; otherwise "05/08/26" would be read month-first.
        const workbook = XLSX.read(e.target?.result, { type: 'array', raw: true });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!worksheet) throw new Error('The file has no sheets.');
        const rows: Row[] = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          raw: false,
          defval: '',
        });
        const rawRows: Row[] = XLSX.utils.sheet_to_json(worksheet, {
          header: 1,
          raw: true,
          defval: '',
        });
        resolve(parseStatementRows(rows, rawRows));
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
};
