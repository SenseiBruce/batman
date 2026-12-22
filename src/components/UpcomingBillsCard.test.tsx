import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Subscription } from '../services/subscriptionService';
import { UpcomingBillsCard } from './UpcomingBillsCard';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${n}` }),
}));

vi.mock('../services/subscriptionStorageService', () => ({
  getSubscriptions: vi.fn(),
}));

import { getSubscriptions } from '../services/subscriptionStorageService';

// Made-up subscriptions.
const sub = (id: string, nextDueDate: string, amount: number): Subscription => ({
  id,
  merchant: id,
  amount,
  lastPaymentDate: '2026-11-20',
  nextDueDate,
  frequencyDays: 30,
});

const renderCard = () =>
  render(
    <MemoryRouter>
      <UpcomingBillsCard today="2026-12-22" />
    </MemoryRouter>
  );

describe('UpcomingBillsCard', () => {
  beforeEach(() => {
    vi.mocked(getSubscriptions).mockReset();
  });

  it('lists the bills due this week with their total', async () => {
    vi.mocked(getSubscriptions).mockResolvedValue([
      sub('Video Plus', '2026-12-23', 649),
      sub('Music Max', '2026-12-26', 119),
      sub('Far Away', '2027-01-15', 999),
    ]);
    renderCard();

    expect(await screen.findByText('Bills due soon')).toBeInTheDocument();
    expect(screen.getByText('Video Plus')).toBeInTheDocument();
    expect(screen.getByText('Tomorrow')).toBeInTheDocument();
    expect(screen.getByText('Music Max')).toBeInTheDocument();
    expect(screen.getByText('In 4 days')).toBeInTheDocument();
    expect(screen.queryByText('Far Away')).toBeNull();
    expect(screen.getByText('₹768')).toBeInTheDocument();
    expect(screen.getByText(/2 bills/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See all subscriptions' })).toHaveAttribute(
      'href',
      '/subscriptions'
    );
  });

  it('shows nothing when no bill is due this week', async () => {
    vi.mocked(getSubscriptions).mockResolvedValue([sub('Far Away', '2027-01-15', 999)]);
    const { container } = renderCard();
    await vi.waitFor(() => expect(getSubscriptions).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing when subscriptions cannot be read', async () => {
    vi.mocked(getSubscriptions).mockRejectedValue(new Error('locked'));
    const { container } = renderCard();
    await vi.waitFor(() => expect(getSubscriptions).toHaveBeenCalled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
  });
});
