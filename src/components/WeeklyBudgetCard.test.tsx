import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Category, Transaction } from '../types';
import { WeeklyBudgetCard } from './WeeklyBudgetCard';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${n}` }),
}));

const debit = (id: string, amount: number, date: string, category: string): Transaction => ({
  id,
  amount,
  type: 'debit',
  category,
  merchant: id,
  date,
  isManual: true,
});

const make = (id: string, budget: number, period: 'weekly' | 'monthly' = 'weekly'): Category => ({
  id,
  name: id,
  color: '#fff',
  icon: '•',
  budget,
  budgetConfig: { period, rollover: false, alerts: { enabled: true, threshold: 80 } },
});

// Tuesday 22 Dec 2026: this week is 21-27 Dec, last week 14-20 Dec.
const today = '2026-12-22';
const txs = [
  debit('a', 400, '2026-12-21T12:00:00', 'coffee'),
  debit('b', 300, '2026-12-22T12:00:00', 'travel'),
  debit('c', 100, '2026-12-16T12:00:00', 'coffee'),
  debit('d', 5000, '2026-12-22T12:00:00', 'rent'),
];

describe('WeeklyBudgetCard', () => {
  it('shows nothing when no budget is weekly', () => {
    render(<WeeklyBudgetCard categories={[make('rent', 9000, 'monthly')]} transactions={txs} today={today} />);
    expect(screen.queryByTestId('weekly-budget-card')).toBeNull();
  });

  it("shows this week's spending against the weekly budgets only", () => {
    render(
      <WeeklyBudgetCard
        categories={[make('coffee', 500), make('travel', 1000), make('rent', 9000, 'monthly')]}
        transactions={txs}
        today={today}
      />
    );
    const card = screen.getByTestId('weekly-budget-card');
    expect(within(card).getByText(/This week · Dec 21 – Dec 27/)).toBeInTheDocument();
    expect(within(card).getByText('₹700 of ₹1500')).toBeInTheDocument();
    expect(within(card).getByText('47%')).toBeInTheDocument();
    // ₹800 left over 6 days (Tuesday to Sunday).
    expect(within(card).getByText(/6 days left/)).toBeInTheDocument();
    expect(within(card).getByText('₹133')).toBeInTheDocument();
    expect(within(screen.getByTestId('weekly-row-coffee')).getByText('₹400 / ₹500')).toBeInTheDocument();
    expect(screen.queryByTestId('weekly-row-rent')).toBeNull();
  });

  it('looks back a week and comes back', () => {
    render(<WeeklyBudgetCard categories={[make('coffee', 500)]} transactions={txs} today={today} />);
    expect(screen.getByLabelText('Next week')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Previous week'));
    expect(screen.getByText(/Last week · Dec 14 – Dec 20/)).toBeInTheDocument();
    expect(screen.getByText('₹100 / ₹500')).toBeInTheDocument();
    expect(screen.getByText('Daily average')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Next week'));
    expect(screen.getByText(/This week/)).toBeInTheDocument();
  });
});
