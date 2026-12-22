import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Category, Transaction } from '../types';
import CategoryTrends from './CategoryTrends';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ formatAmount: (n: number) => `₹${n}` }),
}));

// Charts need a real layout; show which lines would be drawn instead.
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  LineChart: ({ children }: { children: React.ReactNode }) => <div data-testid="chart">{children}</div>,
  Line: ({ dataKey }: { dataKey: string }) => <span data-testid="line">{dataKey}</span>,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  Legend: () => null,
}));

const categories: Category[] = [];
let n = 0;
const spend = (date: string, category: string, amount: number): Transaction =>
  ({ id: `t${n++}`, date, category, amount, type: 'debit', merchant: 'Shop' }) as Transaction;

const now = new Date(2026, 11, 16, 12);
const history = ['2026-09-10', '2026-10-10', '2026-11-10'].flatMap((d) => [
  spend(d, 'Food', 1000),
  spend(d, 'Travel', 400),
]);

describe('CategoryTrends', () => {
  it('shows nothing without spending', () => {
    const { container } = render(<CategoryTrends transactions={[]} categories={categories} now={now} />);
    expect(container.innerHTML).toBe('');
  });

  it('compares this month with the usual month', () => {
    render(
      <CategoryTrends
        transactions={[...history, spend('2026-12-05', 'Food', 1200), spend('2026-12-05', 'Travel', 100)]}
        categories={categories}
        now={now}
      />,
    );
    expect(screen.getByText('This month vs your usual month')).toBeTruthy();
    expect(screen.getByText('Already ₹200 over your usual month')).toBeTruthy();
    expect(screen.getByText('Below usual: 25% of a usual month spent')).toBeTruthy();
    expect(screen.getByText(/average of the last 3 months with spending/)).toBeTruthy();
  });

  it('draws one category after tapping it, and the top three again after Show top 3', () => {
    render(
      <CategoryTrends
        transactions={[...history, spend('2026-12-05', 'Food', 500), spend('2026-12-05', 'Gifts', 50)]}
        categories={categories}
        now={now}
      />,
    );
    const lines = () => screen.getAllByTestId('line').map((el) => el.textContent);
    expect(lines()).toEqual(['Food', 'Travel', 'Gifts']);

    fireEvent.click(screen.getByRole('button', { name: 'Show Travel trend' }));
    expect(lines()).toEqual(['Travel']);
    expect(screen.getByText('Travel (6 Months)')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Show top 3' }));
    expect(lines()).toEqual(['Food', 'Travel', 'Gifts']);
  });

  it('lists five categories until Show all is pressed', () => {
    const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    render(
      <CategoryTrends
        transactions={names.map((name, i) => spend('2026-12-05', name, 100 + i))}
        categories={categories}
        now={now}
      />,
    );
    expect(screen.getAllByRole('button', { name: /^Show . trend$/ })).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 7 categories' }));
    expect(screen.getAllByRole('button', { name: /^Show . trend$/ })).toHaveLength(7);
  });
});
