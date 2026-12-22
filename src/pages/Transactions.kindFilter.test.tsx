import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Transactions from './Transactions';
import { Category, Transaction } from '../types';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    formatAmount: (n: number) => `₹${n}`,
    currencySymbol: '₹',
    currencyCode: 'INR',
    setCurrency: vi.fn(),
  }),
}));

vi.mock('../services/smsService', () => ({
  fetchAllSmsTransactions: vi.fn(),
  checkSmsPermissionsOnly: vi.fn(),
}));

vi.mock('../services/statementService', () => ({
  parseStatement: vi.fn(),
}));

vi.mock('../services/secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn(),
  },
}));

vi.mock('../services/merchantLearningService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/merchantLearningService')>();
  return {
    ...actual,
    MerchantLearningService: { learnMapping: vi.fn().mockResolvedValue(undefined) },
  };
});

vi.mock('../utils/export', () => ({
  exportToCSV: vi.fn(),
}));

vi.mock('../services/hapticService', () => ({
  HapticService: {
    success: vi.fn(),
    light: vi.fn(),
    error: vi.fn(),
    medium: vi.fn(),
    heavy: vi.fn(),
    selectionChanged: vi.fn(),
  },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'web' },
}));

// Made-up transactions.
const categories: Category[] = [
  { id: '1', name: 'Food & Dining', color: '#F87171', icon: '🍔', budget: 5000 },
];

const base: Transaction = {
  id: 'base',
  amount: 250,
  type: 'debit',
  category: 'Food & Dining',
  merchant: 'Base',
  date: new Date().toISOString(),
  isManual: true,
};

const transactions: Transaction[] = [
  { ...base, id: 'e1', merchant: 'Cafe Example' },
  { ...base, id: 'i1', merchant: 'Salary Example', type: 'credit', amount: 50000 },
  { ...base, id: 'n1', merchant: 'Card Bill Example', isTransfer: true, amount: 9000 },
];

const renderPage = () =>
  render(
    <Transactions
      transactions={transactions}
      categories={categories}
      onDelete={vi.fn()}
      onAdd={vi.fn()}
      onBulkAdd={vi.fn()}
    />
  );

const shown = () =>
  ['Cafe Example', 'Salary Example', 'Card Bill Example'].filter((name) => screen.queryByText(name));

describe('Transactions kind filter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows everything at first, with All selected', () => {
    renderPage();
    expect(shown()).toEqual(['Cafe Example', 'Salary Example', 'Card Bill Example']);
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('narrows the list to spending, income or not counted', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Spending' }));
    expect(shown()).toEqual(['Cafe Example']);
    expect(screen.getByRole('button', { name: 'Spending' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Income' }));
    expect(shown()).toEqual(['Salary Example']);

    fireEvent.click(screen.getByRole('button', { name: 'Not counted' }));
    expect(shown()).toEqual(['Card Bill Example']);

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(shown()).toEqual(['Cafe Example', 'Salary Example', 'Card Bill Example']);
  });

  it('resets the chips when the empty list is cleared', () => {
    render(
      <Transactions
        transactions={[transactions[0]]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Income' }));
    expect(screen.queryByText('Cafe Example')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear Search' }));
    expect(screen.getByText('Cafe Example')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  });
});
