import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import BudgetSettingsPage from './BudgetSettingsPage';
import type { Category, Transaction } from '../types';
import { localMonth, shiftMonth } from '../utils/localDate';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${n}` }),
}));

vi.mock('../services/hapticService', () => ({
  HapticService: { selectionChanged: vi.fn(), success: vi.fn(), light: vi.fn() },
}));

const food: Category = { id: '1', name: 'Food', color: '#fff', icon: '🍔', budget: 5000 };
const travel: Category = { id: '2', name: 'Travel', color: '#fff', icon: '✈️', budget: 2000 };

const thisMonth = localMonth(new Date());
const on = (monthsBack: number, day: string) => `${shiftMonth(thisMonth, -monthsBack)}-${day}T12:00:00`;
const debit = (id: string, amount: number, date: string, category = 'Food'): Transaction => ({
  id,
  amount,
  type: 'debit',
  category,
  merchant: id,
  date,
  isManual: true,
});

// Tracking started four months ago; the last three finished months cost 3,000, 4,000 and 6,000.
const transactions = [
  debit('start', 10, on(4, '01'), 'Other'),
  debit('a', 3000, on(3, '10')),
  debit('b', 4000, on(2, '10')),
  debit('c', 6000, on(1, '10')),
];

const open = (onUpdateCategory = vi.fn(), txs: Transaction[] = transactions) => {
  render(
    <BudgetSettingsPage
      categories={[food, travel]}
      transactions={txs}
      onUpdateCategory={onUpdateCategory}
      onBack={vi.fn()}
    />
  );
  return onUpdateCategory;
};

describe('Budget Settings: amount from your spending', () => {
  it('shows what the category usually costs and fills the amount in on Use', () => {
    const onUpdate = open();
    fireEvent.click(screen.getByText('Food'));

    expect(
      screen.getByText('You spent about ₹4333.33 a month on Food over the last 3 months.')
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Use ₹4400' }));
    expect(screen.getByRole('spinbutton')).toHaveValue(4400);
    expect(screen.queryByRole('button', { name: 'Use ₹4400' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Food', budget: 4400 }));
  });

  it('follows the period picked', () => {
    open();
    fireEvent.click(screen.getByText('Food'));
    fireEvent.click(screen.getByRole('button', { name: 'weekly' }));
    expect(screen.getByText(/a week on Food over the last 8 weeks\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'yearly' }));
    expect(screen.getByText(/^At your average month over the last 4 months, Food comes to about/)).toBeInTheDocument();
  });

  it('offers no amount for a category with no spending', () => {
    open();
    fireEvent.click(screen.getByText('Travel'));
    expect(screen.getByText('Nothing spent on Travel in the last 3 months.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Use / })).not.toBeInTheDocument();
  });

  it('says nothing until a whole month has been tracked', () => {
    open(vi.fn(), []);
    fireEvent.click(screen.getByText('Food'));
    expect(screen.queryByText(/You spent about/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Use / })).not.toBeInTheDocument();
  });
});
