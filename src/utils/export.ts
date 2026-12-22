import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Transaction } from '../types';

export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled' | 'empty' | 'failed';

const HEADERS = ['Date', 'Time', 'Merchant', 'Category', 'Amount', 'Type', 'Description', 'Note'];

/**
 * Quote a cell for CSV. A cell that starts with =, +, -, @, a tab or a return
 * would run as a formula in Excel or Sheets, and merchant names and SMS text
 * come from messages anyone can send, so such cells get a leading apostrophe.
 */
export function csvCell(value: string | number): string {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const pad = (n: number) => String(n).padStart(2, '0');

// A date saved without a time of day (a bare date, or exactly UTC midnight,
// which is how SMS with only a date are stored) keeps its written day.
const DATE_ONLY = /^(\d{4}-\d{2}-\d{2})(?:T00:00(?::00(?:\.000)?)?Z)?$/;

/** Local date and time, so a payment at 1 AM IST is not filed under the day before. */
function localDateTime(iso: string): [string, string] {
  const dateOnly = DATE_ONLY.exec(iso);
  if (dateOnly) return [dateOnly[1], ''];
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return [iso, ''];
  return [
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  ];
}

/** Build the CSV text, with a byte-order mark so Excel reads ₹ and other characters right. */
export function buildTransactionsCsv(transactions: Transaction[]): string {
  const rows = transactions.map((t) => {
    const [date, time] = localDateTime(t.date);
    return [
      date,
      time,
      t.merchant,
      t.category,
      Number.isFinite(t.amount) ? Number(t.amount.toFixed(2)) : '',
      t.type,
      t.rawSms || '',
      t.note || '',
    ].map(csvCell);
  });
  return '﻿' + [HEADERS.map(csvCell), ...rows].map((row) => row.join(',')).join('\r\n');
}

export function exportFilename(now: Date = new Date()): string {
  return `transactions_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
}

const isCancel = (error: unknown) =>
  /cancel/i.test(error instanceof Error ? error.message : String(error ?? ''));

export const exportToCSV = async (transactions: Transaction[]): Promise<ExportOutcome> => {
  if (transactions.length === 0) return 'empty';
  const csv = buildTransactionsCsv(transactions);
  const fileName = exportFilename();

  try {
    if (!Capacitor.isNativePlatform()) {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      return 'downloaded';
    }

    const result = await Filesystem.writeFile({
      path: fileName,
      data: csv,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: 'Export Transactions',
      text: 'Here are your transactions',
      url: result.uri,
      dialogTitle: 'Export Transactions',
    });
    return 'shared';
  } catch (error) {
    if (isCancel(error)) return 'cancelled';
    console.error('Export failed:', error);
    return 'failed';
  }
};
