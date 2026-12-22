import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AddTransaction from './AddTransaction';
import { Category, Transaction } from '../types';
import { localDay } from '../utils/localDate';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    formatAmount: (n: number) => `₹${n}`,
    formatExactAmount: (n: number) => `₹${n}`,
    currencySymbol: '₹',
    currencyCode: 'INR',
    setCurrency: vi.fn(),
  }),
}));

vi.mock('../services/smsService', () => ({
  parseSmsToTransaction: vi.fn(),
}));

import { parseSmsToTransaction } from '../services/smsService';

const categories: Category[] = [
  { id: '1', name: 'Food & Dining', color: '#F87171', icon: '🍔', budget: 5000 },
  { id: '2', name: 'Other', color: '#9CA3AF', icon: '📦', budget: 1000 },
];

function renderPage(onAdd: (t: Transaction) => void, state?: unknown, saved: Transaction[] = []) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/add', state }]}>
      <Routes>
        <Route
          path="/add"
          element={<AddTransaction onAdd={onAdd} categories={categories} transactions={saved} />}
        />
        <Route path="/" element={<p>Home screen</p>} />
      </Routes>
    </MemoryRouter>
  );
}

const fill = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDay(d);
};

describe('Add Transaction', () => {
  beforeEach(() => {
    vi.mocked(parseSmsToTransaction).mockReset();
  });

  describe('manual entry', () => {
    const openManual = (onAdd: (t: Transaction) => void) => {
      renderPage(onAdd);
      fireEvent.click(screen.getByRole('button', { name: 'Manual Entry' }));
    };

    it('saves an expense dated today with the current time', async () => {
      const onAdd = vi.fn();
      openManual(onAdd);
      fill(/^Amount/, '240');
      fill(/Merchant/, 'Chai Point');
      fireEvent.click(screen.getByRole('button', { name: 'Save Transaction' }));

      await screen.findByText('Home screen');
      const tx = onAdd.mock.calls[0][0] as Transaction;
      expect(tx).toMatchObject({
        amount: 240,
        merchant: 'Chai Point',
        type: 'debit',
        category: 'Food & Dining',
        isManual: true,
      });
      expect(localDay(tx.date)).toBe(localDay(new Date()));
    });

    it('saves income on an earlier day', async () => {
      const onAdd = vi.fn();
      openManual(onAdd);
      fireEvent.click(screen.getByRole('button', { name: 'Income' }));
      expect(screen.getByRole('button', { name: 'Income' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      fill(/^Amount/, '85000');
      fill(/Source/, 'Salary');
      fill(/^Date/, daysAgo(3));
      fill(/Category/, 'Other');
      fireEvent.click(screen.getByRole('button', { name: 'Save Transaction' }));

      await screen.findByText('Home screen');
      expect(onAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'credit',
          amount: 85000,
          merchant: 'Salary',
          category: 'Other',
          date: `${daysAgo(3)}T00:00:00.000Z`,
        })
      );
    });

    it('does not offer a future date', () => {
      openManual(vi.fn());
      expect(screen.getByLabelText(/^Date/)).toHaveAttribute('max', localDay(new Date()));
    });

    it('explains a bad amount and saves nothing', () => {
      const onAdd = vi.fn();
      openManual(onAdd);
      fill(/^Amount/, '0');
      fill(/Merchant/, 'Chai Point');
      fireEvent.click(screen.getByRole('button', { name: 'Save Transaction' }));

      expect(screen.getByRole('alert')).toHaveTextContent('Enter an amount above zero.');
      expect(onAdd).not.toHaveBeenCalled();
    });

    it('explains a future date and saves nothing', () => {
      const onAdd = vi.fn();
      openManual(onAdd);
      fill(/^Amount/, '50');
      fill(/Merchant/, 'Auto');
      fill(/^Date/, daysAgo(-2));
      fireEvent.click(screen.getByRole('button', { name: 'Save Transaction' }));

      expect(screen.getByRole('alert')).toHaveTextContent('The date cannot be in the future.');
      expect(onAdd).not.toHaveBeenCalled();
    });

    it('starts from the amount, merchant and category it was opened with', () => {
      renderPage(vi.fn(), {
        initialAmount: 1999,
        initialMerchant: 'Headphones',
        initialCategory: 'Other',
      });
      expect(screen.getByLabelText(/^Amount/)).toHaveValue(1999);
      expect(screen.getByLabelText(/Merchant/)).toHaveValue('Headphones');
      expect(screen.getByLabelText(/Category/)).toHaveValue('Other');
    });
  });

  describe('pasted SMS', () => {
    const paste = (text: string) => {
      fill(/Bank SMS text/, text);
      fireEvent.click(screen.getByRole('button', { name: /Parse & Add/ }));
    };

    it('uses the full SMS parser and adds the result as reviewed', async () => {
      const parsed: Transaction = {
        id: 'sms-REF123',
        amount: 145000,
        type: 'debit',
        category: 'Other',
        merchant: 'ACME',
        date: '2025-11-05T00:00:00.000Z',
        isManual: false,
        rawSms: 'Sent Rs.1,45,000 ...',
        isPending: true,
      };
      vi.mocked(parseSmsToTransaction).mockResolvedValue(parsed);
      const onAdd = vi.fn();
      renderPage(onAdd);

      paste('Sent Rs.1,45,000 From Bank A/C *0000 To ACME On 05/11/25 Ref REF123');

      await screen.findByText('Home screen');
      expect(parseSmsToTransaction).toHaveBeenCalledWith(
        'Sent Rs.1,45,000 From Bank A/C *0000 To ACME On 05/11/25 Ref REF123',
        expect.any(String),
        ''
      );
      expect(onAdd).toHaveBeenCalledWith({ ...parsed, isPending: false });
    });

    it.each([
      ['the same id', { id: 'sms-REF123' }],
      ['the same day, payee, amount and type', { id: 'other-id' }],
    ])('does not add an SMS already saved with %s', async (_label, overrides) => {
      const parsed: Transaction = {
        id: 'sms-REF123',
        amount: 450,
        type: 'debit',
        category: 'Food & Dining',
        merchant: 'SWIGGY',
        date: '2025-11-23T00:00:00.000Z',
        isManual: false,
        isPending: true,
      };
      vi.mocked(parseSmsToTransaction).mockResolvedValue(parsed);
      const onAdd = vi.fn();
      renderPage(onAdd, undefined, [{ ...parsed, isPending: false, ...overrides }]);

      paste('Rs 450 debited at SWIGGY on 23-Nov-25 Ref REF123');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'This SMS is already in your transactions.'
      );
      expect(onAdd).not.toHaveBeenCalled();
    });

    it('falls back to the simple reader for text the full parser skips', async () => {
      vi.mocked(parseSmsToTransaction).mockResolvedValue(null);
      const onAdd = vi.fn();
      renderPage(onAdd);

      paste('Rs 450 debited from A/c XX0000 at SWIGGY on 23-Nov-25');

      await screen.findByText('Home screen');
      expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ amount: 450, type: 'debit' }));
    });

    it('explains when no amount can be read', async () => {
      vi.mocked(parseSmsToTransaction).mockResolvedValue(null);
      const onAdd = vi.fn();
      renderPage(onAdd);

      paste('Your OTP is ready');

      expect(await screen.findByRole('alert')).toHaveTextContent(/Could not read an amount/);
      expect(onAdd).not.toHaveBeenCalled();
    });

    it('explains when the parser fails', async () => {
      vi.mocked(parseSmsToTransaction).mockRejectedValue(new Error('storage'));
      renderPage(vi.fn());

      paste('Rs 450 debited');

      expect(await screen.findByRole('alert')).toHaveTextContent(/Could not read this SMS/);
      await waitFor(() =>
        expect(screen.getByRole('button', { name: /Parse & Add/ })).not.toBeDisabled()
      );
    });
  });
});
