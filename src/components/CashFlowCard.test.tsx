import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Transaction } from '../types';
import { CashFlowCard } from './CashFlowCard';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '$', formatAmount: (n: number) => `$${n}` }),
}));

const tx = (id: string, amount: number, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id,
  amount,
  type: 'debit',
  category: 'Food & Dining',
  merchant: id,
  date,
  isManual: true,
  ...over,
});

describe('CashFlowCard', () => {
  it('stays hidden with no income or spending', () => {
    const { container } = render(<CashFlowCard transactions={[]} selectedMonth="2026-12" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows income, spending, savings and the change from the month before', () => {
    render(
      <CashFlowCard
        selectedMonth="2026-12"
        transactions={[
          tx('salary', 50000, '2026-12-01T10:00:00', { type: 'credit' }),
          tx('rent', 20000, '2026-12-05T10:00:00'),
          tx('card bill', 30000, '2026-12-06T10:00:00', { isTransfer: true }),
          tx('nov salary', 50000, '2026-11-01T10:00:00', { type: 'credit' }),
          tx('nov rent', 40000, '2026-11-05T10:00:00'),
        ]}
      />
    );
    expect(screen.getByText('Money in and out · December 2026')).toBeInTheDocument();
    expect(screen.getByTestId('cash-flow-income')).toHaveTextContent('$50000');
    expect(screen.getByTestId('cash-flow-spending')).toHaveTextContent('$20000');
    expect(screen.getByTestId('cash-flow-net')).toHaveTextContent('$30000');
    expect(screen.getByText('Saved 60% of income')).toBeInTheDocument();
    expect(screen.getByTestId('cash-flow-change')).toHaveTextContent('$20000 more saved than the month before.');
  });

  it('says when more went out than came in, and when there is no income yet', () => {
    render(
      <CashFlowCard selectedMonth="2026-12" transactions={[tx('rent', 20000, '2026-12-05T10:00:00')]} />
    );
    expect(screen.getByText('Overspent')).toBeInTheDocument();
    expect(screen.getByTestId('cash-flow-net')).toHaveTextContent('$20000');
    expect(screen.queryByText(/Saved .* of income/)).not.toBeInTheDocument();
    expect(screen.getByTestId('cash-flow-change')).toHaveTextContent(
      'No income or spending the month before to compare. No income recorded for this month'
    );
  });
});
