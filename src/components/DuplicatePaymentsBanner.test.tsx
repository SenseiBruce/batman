import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Transaction } from '../types';
import { DuplicatePaymentsBanner } from './DuplicatePaymentsBanner';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${n}` }),
}));

const tx = (id: string, merchant: string, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  amount: 250,
  type: 'debit',
  category: 'Food',
  merchant,
  date,
  isManual: false,
  ...extra,
});

const hand = tx('hand', 'Swiggy', '2026-12-22T08:00:00Z', { isManual: true });
const sms = tx('sms', 'UPI-SWIGGY', '2026-12-22T08:20:00Z', { rawSms: 'Rs 250 debited' });
const other = tx('other', 'Zomato', '2026-12-22T09:00:00Z');

describe('DuplicatePaymentsBanner', () => {
  beforeEach(() => localStorage.clear());

  it('shows nothing when no payment looks saved twice', () => {
    render(<DuplicatePaymentsBanner transactions={[hand, other]} onDelete={vi.fn()} />);
    expect(screen.queryByTestId('duplicate-payments')).toBeNull();
  });

  it('lists the copies and deletes the one picked after a confirm', () => {
    const onDelete = vi.fn();
    render(<DuplicatePaymentsBanner transactions={[hand, sms, other]} onDelete={onDelete} />);
    expect(screen.getByText('1 payment may be saved twice')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    const group = screen.getByTestId('duplicate-group');
    expect(within(group).getByText('Swiggy')).toBeInTheDocument();
    expect(within(group).getByText('UPI-SWIGGY')).toBeInTheDocument();
    expect(within(group).queryByText('Zomato')).toBeNull();
    expect(within(group).getByText(/Added by hand/)).toBeInTheDocument();
    expect(within(group).getByText(/From SMS/)).toBeInTheDocument();

    fireEvent.click(within(group).getByRole('button', { name: /Delete Swiggy/ }));
    expect(screen.getByText(/The other copy stays/)).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    const dialogButtons = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);
    expect(onDelete).toHaveBeenCalledWith('hand');
  });

  it('cancelling the confirm deletes nothing', () => {
    const onDelete = vi.fn();
    render(<DuplicatePaymentsBanner transactions={[hand, sms]} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    fireEvent.click(screen.getByRole('button', { name: /Delete UPI-SWIGGY/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.queryByText(/The other copy stays/)).toBeNull();
  });

  it('remembers a group marked as separate payments', () => {
    const { unmount } = render(<DuplicatePaymentsBanner transactions={[hand, sms]} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not a duplicate, keep all' }));
    expect(screen.queryByTestId('duplicate-payments')).toBeNull();
    unmount();

    render(<DuplicatePaymentsBanner transactions={[hand, sms]} onDelete={vi.fn()} />);
    expect(screen.queryByTestId('duplicate-payments')).toBeNull();
  });
});
