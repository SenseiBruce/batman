import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Transaction } from '../types';
import { NoSpendDaysCard } from './NoSpendDaysCard';

const tx = (id: string, date: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  amount: 100,
  type: 'debit',
  category: 'Food',
  merchant: id,
  date,
  isManual: true,
  ...extra,
});

const txs = [tx('a', '2026-12-01T10:00:00'), tx('b', '2026-12-05T10:00:00')];

describe('NoSpendDaysCard', () => {
  it('shows the count, the streak and the best run for this month', () => {
    render(<NoSpendDaysCard transactions={txs} selectedMonth="2026-12" today="2026-12-08" />);
    expect(screen.getByTestId('no-spend-count')).toHaveTextContent('6 of 8 days');
    expect(screen.getByTestId('no-spend-streak')).toHaveTextContent('3-day no-spend streak (today so far)');
    expect(screen.getByTestId('no-spend-best')).toHaveTextContent('Best run this month: 3 days in a row');
    expect(screen.getAllByRole('img')).toHaveLength(31);
    expect(screen.getByLabelText(/Dec 5: spent/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Dec 8: no spending so far today/)).toBeInTheDocument();
  });

  it('says the streak restarts after spending today', () => {
    render(<NoSpendDaysCard transactions={[...txs, tx('c', '2026-12-08T09:00:00')]} selectedMonth="2026-12" today="2026-12-08" />);
    expect(screen.getByTestId('no-spend-streak')).toHaveTextContent('You spent today');
  });

  it('shows no streak line for a past month', () => {
    render(<NoSpendDaysCard transactions={txs} selectedMonth="2026-12" today="2027-01-03" />);
    expect(screen.getByTestId('no-spend-count')).toHaveTextContent('29 of 31 days');
    expect(screen.queryByTestId('no-spend-streak')).toBeNull();
  });

  it('shows nothing before tracking began', () => {
    render(<NoSpendDaysCard transactions={txs} selectedMonth="2026-11" today="2026-12-08" />);
    expect(screen.queryByTestId('no-spend-card')).toBeNull();
  });
});
