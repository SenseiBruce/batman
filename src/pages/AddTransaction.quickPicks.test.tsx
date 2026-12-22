import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

const categories: Category[] = [
  { id: '1', name: 'Food & Dining', color: '#F87171', icon: '🍔', budget: 5000 },
  { id: '2', name: 'Transport', color: '#60A5FA', icon: '🚕', budget: 2000 },
  { id: '3', name: 'Income', color: '#34D399', icon: '💰', budget: 0 },
];

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};

const saved: Transaction[] = [
  { id: 'a', amount: 60, type: 'debit', category: 'Transport', merchant: 'Auto', date: daysAgo(1), isManual: true },
  { id: 'b', amount: 60, type: 'debit', category: 'Transport', merchant: 'Auto', date: daysAgo(3), isManual: true },
  { id: 'c', amount: 500, type: 'credit', category: 'Income', merchant: 'Pocket money', date: daysAgo(5), isManual: true },
  { id: 'd', amount: 999, type: 'debit', category: 'Food & Dining', merchant: 'Swiggy', date: daysAgo(2), isManual: false },
];

function renderManual(onAdd: (t: Transaction) => void, transactions: Transaction[] = saved) {
  render(
    <MemoryRouter initialEntries={['/add']}>
      <Routes>
        <Route
          path="/add"
          element={<AddTransaction onAdd={onAdd} categories={categories} transactions={transactions} />}
        />
        <Route path="/" element={<p>Home screen</p>} />
      </Routes>
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Manual Entry' }));
}

describe('Add Transaction: Add again', () => {
  it('lists entries added by hand, most used first, and leaves out SMS payments', () => {
    renderManual(vi.fn());
    const section = screen.getByRole('region', { name: 'Add again' });
    const buttons = Array.from(section.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));
    expect(buttons).toEqual(['Fill in Auto, ₹60', 'Fill in Pocket money, ₹500, income']);
    expect(screen.queryByRole('button', { name: /Swiggy/ })).not.toBeInTheDocument();
  });

  it('fills the form from a pick and saves it for today only when Save is pressed', () => {
    const onAdd = vi.fn();
    renderManual(onAdd);
    fireEvent.click(screen.getByRole('button', { name: 'Fill in Auto, ₹60' }));

    expect(screen.getByLabelText('Amount')).toHaveValue(60);
    expect(screen.getByLabelText(/Merchant/)).toHaveValue('Auto');
    expect(screen.getByLabelText('Category')).toHaveValue('Transport');
    expect(onAdd).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Save Transaction' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    const added = onAdd.mock.calls[0][0] as Transaction;
    expect(added).toMatchObject({ amount: 60, merchant: 'Auto', category: 'Transport', type: 'debit' });
    expect(localDay(added.date)).toBe(localDay(new Date()));
  });

  it('switches to income for an income pick', () => {
    renderManual(vi.fn());
    fireEvent.click(screen.getByRole('button', { name: 'Fill in Pocket money, ₹500, income' }));
    expect(screen.getByRole('button', { name: 'Income' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText(/Source/)).toHaveValue('Pocket money');
  });

  it('keeps the chosen category when the pick has a category that no longer exists', () => {
    renderManual(vi.fn(), [
      { id: 'x', amount: 40, type: 'debit', category: 'Gone', merchant: 'Tea', date: daysAgo(1), isManual: true },
    ]);
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Transport' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fill in Tea, ₹40' }));
    expect(screen.getByLabelText('Category')).toHaveValue('Transport');
  });

  it('shows nothing when nothing was added by hand', () => {
    renderManual(vi.fn(), []);
    expect(screen.queryByText('Add again')).not.toBeInTheDocument();
  });
});
