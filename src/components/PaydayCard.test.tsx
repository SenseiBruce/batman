import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { Transaction } from '../types';
import { PaydayCard } from './PaydayCard';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${Math.round(n)}` }),
}));

const credit = (id: string, amount: number, date: string): Transaction => ({
  id,
  amount,
  type: 'credit',
  category: 'Income',
  merchant: 'ACME Payroll',
  date,
  isManual: false,
});
const debit = (id: string, amount: number, date: string): Transaction => ({
  id,
  amount,
  type: 'debit',
  category: 'Food',
  merchant: id,
  date,
  isManual: true,
});

const salary = [
  credit('s1', 80000, '2026-10-01T10:00:00'),
  credit('s2', 80000, '2026-11-01T10:00:00'),
  credit('s3', 80000, '2026-12-01T10:00:00'),
];

describe('PaydayCard', () => {
  it('stays hidden without a regular pay', () => {
    const { container } = render(<PaydayCard transactions={[salary[2]]} today="2026-12-22" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('counts down to the next pay and spreads what is left over the days to it', () => {
    render(
      <PaydayCard transactions={[...salary, debit('rent', 30000, '2026-12-02T10:00:00')]} today="2026-12-22" />
    );
    expect(screen.getByText('in 10 days')).toBeInTheDocument();
    expect(screen.getByText('around Fri, Jan 1')).toBeInTheDocument();
    expect(screen.getByText('ACME Payroll, usually ₹80000')).toBeInTheDocument();
    expect(screen.getByText('Since Dec 1')).toBeInTheDocument();
    expect(screen.getByText('+₹80000')).toBeInTheDocument();
    expect(screen.getByText('−₹30000')).toBeInTheDocument();
    expect(
      screen.getByText('About ₹5000 a day until payday keeps you within what came in since Dec 1.')
    ).toBeInTheDocument();
    // 21 of 31 days since the last pay.
    expect(screen.getByRole('progressbar', { name: 'Time since your last pay' })).toHaveAttribute(
      'aria-valuenow',
      '68'
    );
  });

  it('says when more went out than came in', () => {
    render(
      <PaydayCard transactions={[...salary, debit('trip', 90000, '2026-12-05T10:00:00')]} today="2026-12-22" />
    );
    expect(screen.getByText("You've spent ₹10000 more than came in since Dec 1.")).toBeInTheDocument();
  });

  it('flags a pay that is late', () => {
    render(<PaydayCard transactions={salary} today="2027-01-03" />);
    expect(screen.getByText('2 days late')).toBeInTheDocument();
    expect(screen.getByText('expected Fri, Jan 1')).toBeInTheDocument();
    expect(screen.getByText("Not seen yet. If it came in cash or to an account Jarvis doesn't read, add it in Add Transaction.")).toBeInTheDocument();
  });

  it('says so on payday', () => {
    render(<PaydayCard transactions={salary} today="2027-01-01" />);
    expect(screen.getByText('today')).toBeInTheDocument();
    expect(screen.getByText('Your pay is due today.')).toBeInTheDocument();
  });
});
