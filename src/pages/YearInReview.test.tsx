import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Category, Transaction } from '../types';
import YearInReview from './YearInReview';
import { shareText } from '../services/shareService';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${n}` }),
}));

vi.mock('../services/shareService', () => ({
  shareText: vi.fn(),
}));

const tx = (id: string, amount: number, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  amount,
  type: 'debit',
  category: 'Food',
  merchant: 'Swiggy',
  date,
  isManual: true,
  ...extra,
});

const categories: Category[] = [{ id: '1', name: 'Food', color: '#f00', icon: '🍔', budget: 0 }];

const txs = [
  tx('a', 200, '2025-06-05T10:00:00'),
  tx('b', 300, '2026-01-20T10:00:00'),
  tx('c', 1500, '2026-02-10T10:00:00', { category: 'Shopping', merchant: 'Amazon' }),
  tx('pay', 5000, '2026-01-01T10:00:00', { type: 'credit', merchant: 'Employer' }),
];

const renderPage = (onBack = vi.fn()) =>
  render(<YearInReview transactions={txs} categories={categories} onBack={onBack} today="2026-03-15" />);

describe('YearInReview', () => {
  beforeEach(() => vi.mocked(shareText).mockReset());

  it('shows this year so far with totals, months, categories and merchants', () => {
    renderPage();
    expect(screen.getByTestId('review-year')).toHaveTextContent('2026 so far');
    expect(screen.getByTestId('review-spent')).toHaveTextContent('₹1800');
    expect(screen.getByTestId('review-income')).toHaveTextContent('₹5000');
    expect(screen.getByTestId('review-saved')).toHaveTextContent('₹3200 · 64%');
    expect(screen.getByTestId('review-busiest')).toHaveTextContent('Biggest month: February · ₹1500');
    expect(screen.getByTestId('review-biggest')).toHaveTextContent('Biggest payment: Amazon · ₹1500 on Feb 10');
    expect(screen.getAllByTestId('review-category').map((el) => el.textContent)).toEqual([
      'Shopping₹1500 · 83%',
      'Food₹300 · 17%',
    ]);
    expect(screen.getAllByTestId('review-merchant')).toHaveLength(2);
    expect(screen.getByLabelText('February: ₹1500')).toBeInTheDocument();
    expect(screen.queryByTestId('review-change')).toBeNull();
  });

  it('moves between years and stops at the first and the current one', () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Next year' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }));
    expect(screen.getByTestId('review-year')).toHaveTextContent('2025');
    expect(screen.getByTestId('review-year')).not.toHaveTextContent('so far');
    expect(screen.getByTestId('review-spent')).toHaveTextContent('₹200');
    expect(screen.getByRole('button', { name: 'Previous year' })).toBeDisabled();
  });

  it('says so for a year with nothing in it', () => {
    render(<YearInReview transactions={[]} categories={categories} onBack={vi.fn()} today="2026-03-15" />);
    expect(screen.getByTestId('review-empty')).toHaveTextContent('No transactions in 2026.');
  });

  it('shares a text summary and goes back', async () => {
    vi.mocked(shareText).mockResolvedValue('copied');
    const onBack = vi.fn();
    renderPage(onBack);
    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }));
    await waitFor(() => expect(screen.getByText('Summary copied')).toBeInTheDocument());
    const [text, title] = vi.mocked(shareText).mock.calls[0];
    expect(title).toBe('My 2026 with Jarvis');
    expect(text).toContain('Spent ₹1800 across 2 payments');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalled();
  });
});
