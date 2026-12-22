import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

import { fetchAllSmsTransactions, checkSmsPermissionsOnly } from '../services/smsService';
import { exportToCSV } from '../utils/export';
import { MerchantLearningService } from '../services/merchantLearningService';

const categories: Category[] = [
  { id: '1', name: 'Food & Dining', color: '#F87171', icon: '🍔', budget: 5000 },
];

const sampleTx: Transaction = {
  id: 't1',
  amount: 250,
  type: 'debit',
  category: 'Food & Dining',
  merchant: 'Swiggy',
  date: new Date().toISOString(),
  isManual: true,
};

describe('Transactions page', () => {
  const onBulkAdd = vi.fn();

  beforeEach(() => {
    onBulkAdd.mockReset();
    vi.mocked(checkSmsPermissionsOnly).mockResolvedValue(true);
    vi.mocked(fetchAllSmsTransactions).mockResolvedValue([sampleTx]);
    vi.mocked(exportToCSV).mockReset();
    vi.mocked(exportToCSV).mockResolvedValue('shared');
  });

  it('shows a success toast after SMS sync', async () => {
    render(
      <Transactions
        transactions={[]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    fireEvent.click(screen.getByText('Sync SMS'));
    expect(await screen.findByText('Synced 1 new transactions')).toBeTruthy();
    expect(onBulkAdd).toHaveBeenCalledWith([sampleTx]);
  });

  it('mentions skipped duplicates after SMS sync', async () => {
    onBulkAdd.mockReturnValue({ added: 1, skipped: 2 });
    render(
      <Transactions
        transactions={[]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    fireEvent.click(screen.getByText('Sync SMS'));
    expect(await screen.findByText('Synced 1 new transactions (2 duplicates skipped)')).toBeTruthy();
  });

  it('shows an error toast when SMS sync fails', async () => {
    vi.mocked(fetchAllSmsTransactions).mockRejectedValue(new Error('permission denied'));
    vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    render(
      <Transactions
        transactions={[]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    fireEvent.click(screen.getByText('Sync SMS'));
    expect(await screen.findByText('Sync failed. Check permissions.')).toBeTruthy();
  });

  it('shows a success toast after export', async () => {
    render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    fireEvent.click(screen.getByText('Export'));
    await waitFor(() => expect(exportToCSV).toHaveBeenCalledWith([sampleTx]));
    expect(await screen.findByText('Exported 1 transaction')).toBeTruthy();
  });

  it('exports only the currently filtered transactions', async () => {
    const otherTx: Transaction = {
      ...sampleTx,
      id: 't2',
      merchant: 'Uber',
      category: 'Transport',
      amount: 120,
    };
    render(
      <Transactions
        transactions={[sampleTx, otherTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );

    fireEvent.change(screen.getByPlaceholderText('Search merchant, category or note...'), {
      target: { value: 'Swiggy' },
    });
    await waitFor(() => {
      expect(screen.queryByText('Uber')).toBeNull();
    });

    fireEvent.click(screen.getByText('Export'));
    await waitFor(() => expect(exportToCSV).toHaveBeenCalledWith([sampleTx]));
  });

  it('copies the visible transaction count and filtered spend', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Copy visible transaction count' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('Visible transactions: 1');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy filtered spend' }));
    const monthLabel = new Date().toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `Filtered spend (${monthLabel}): ₹250 debits · ₹0 credits · 1 transactions`,
      );
    });
  });
  it('edits a transaction from the list', async () => {
    const onUpdate = vi.fn();
    render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
        onUpdate={onUpdate}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit Swiggy' }));
    expect(screen.getByRole('dialog', { name: 'Edit transaction' })).toBeTruthy();
    expect((screen.getByLabelText('Amount') as HTMLInputElement).value).toBe('250');

    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '275' } });
    fireEvent.change(screen.getByLabelText('Merchant / Description'), {
      target: { value: 'Swiggy Instamart' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onUpdate).toHaveBeenCalledWith({
      ...sampleTx,
      amount: 275,
      merchant: 'Swiggy Instamart',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await screen.findByText('Transaction updated')).toBeTruthy();
  });

  it('shows the problem and keeps the editor open for a bad amount', () => {
    const onUpdate = vi.fn();
    render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
        onUpdate={onUpdate}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit Swiggy' }));
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByRole('alert').textContent).toBe('Enter an amount above zero.');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('closes the editor without saving when nothing changed', () => {
    const onUpdate = vi.fn();
    render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
        onUpdate={onUpdate}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit Swiggy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('offers no editor when transactions cannot be updated', () => {
    render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    expect(screen.queryByRole('button', { name: 'Edit Swiggy' })).toBeNull();
    expect(screen.getByText('Swiggy')).toBeTruthy();
  });
  it('marks a transaction as not spending and shows it as not counted', () => {
    const onUpdate = vi.fn();
    const { rerender } = render(
      <Transactions
        transactions={[sampleTx]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
        onUpdate={onUpdate}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Edit Swiggy' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Not spending or income/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    const saved = onUpdate.mock.calls[0][0] as Transaction;
    expect(saved).toEqual({ ...sampleTx, isTransfer: true });

    rerender(
      <Transactions
        transactions={[saved]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
        onUpdate={onUpdate}
      />
    );
    expect(screen.getByText('Not counted', { selector: 'p' })).toBeTruthy();
  });

  describe('changing a category', () => {
    const twoCategories: Category[] = [
      ...categories,
      { id: '2', name: 'Groceries', color: '#34D399', icon: '🛒', budget: 3000 },
    ];
    const earlier: Transaction = {
      ...sampleTx,
      id: 't0',
      merchant: 'SWIGGY',
      date: new Date(Date.now() - 60_000).toISOString(),
    };
    const pending: Transaction = { ...sampleTx, id: 'tp', isPending: true };

    const renderPage = (onUpdate = vi.fn(), onBulkUpdate = vi.fn()) => {
      render(
        <Transactions
          transactions={[sampleTx, earlier, pending]}
          categories={twoCategories}
          onDelete={vi.fn()}
          onAdd={vi.fn()}
          onBulkAdd={onBulkAdd}
          onUpdate={onUpdate}
          onBulkUpdate={onBulkUpdate}
        />
      );
      fireEvent.click(screen.getAllByText('Food & Dining', { selector: 'button' })[0]);
      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Groceries' } });
      return { onUpdate, onBulkUpdate };
    };

    beforeEach(() => {
      vi.mocked(MerchantLearningService.learnMapping).mockClear();
    });

    it('remembers the merchant and offers to move its other transactions', () => {
      const { onUpdate, onBulkUpdate } = renderPage();
      expect(onUpdate).toHaveBeenCalledWith({ ...sampleTx, category: 'Groceries' });
      expect(MerchantLearningService.learnMapping).toHaveBeenCalledWith('Swiggy', 'Groceries');
      expect(
        screen.getByText(
          'Also move 1 other Swiggy transaction to Groceries? New ones from Swiggy will go there too.'
        )
      ).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Move them' }));
      expect(onBulkUpdate).toHaveBeenCalledWith([{ ...earlier, category: 'Groceries' }]);
    });

    it('changes only the one transaction when asked', () => {
      const { onBulkUpdate } = renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Just this one' }));
      expect(onBulkUpdate).not.toHaveBeenCalled();
      expect(screen.queryByText(/Also move/)).toBeNull();
    });
  });

  it('shows a note under the transaction and finds it by a word in the note', async () => {
    localStorage.clear();
    const noted: Transaction = { ...sampleTx, id: 'n1', merchant: 'Cafe Example', note: 'Team lunch' };
    render(
      <Transactions
        transactions={[sampleTx, noted]}
        categories={categories}
        onDelete={vi.fn()}
        onAdd={vi.fn()}
        onBulkAdd={onBulkAdd}
      />
    );
    expect(screen.getByText('Team lunch')).toBeTruthy();
    expect(screen.getByText('Swiggy')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Search merchant, category or note...'), {
      target: { value: 'lunch' },
    });
    await waitFor(() => expect(screen.queryByText('Swiggy')).toBeNull());
    expect(screen.getByText('Cafe Example')).toBeTruthy();
  });
});
