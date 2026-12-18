import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { WishlistItem } from '../types';
import WishlistPage from './WishlistPage';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({
    currencySymbol: '₹',
    formatAmount: (n: number) => `₹${n.toLocaleString('en-IN')}`,
  }),
}));

vi.mock('../services/secureStorageService', () => ({
  SecureStorageService: { get: () => Promise.resolve(null) },
}));

const HOUR = 60 * 60 * 1000;
const NOW = Date.parse('2026-06-01T10:00:00.000Z');

const sneakers: WishlistItem = {
  id: 'wish-1',
  name: 'Sneakers',
  amount: 4999,
  dateAdded: new Date(NOW - 2 * HOUR).toISOString(),
  cooldownHours: 72,
  status: 'locked',
};

const setup = (wishlist: WishlistItem[] = [sneakers]) => {
  const props = {
    wishlist,
    onAdd: vi.fn(),
    onUpdate: vi.fn(),
    onDelete: vi.fn(),
    onBuy: vi.fn(),
  };
  render(
    <MemoryRouter>
      <WishlistPage {...props} />
    </MemoryRouter>
  );
  return props;
};

describe('WishlistPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows prices in the chosen currency, not dollars', () => {
    setup();
    expect(screen.getByText('₹4,999')).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it('keeps the countdown moving', () => {
    setup();
    expect(screen.getByText('Unlocks in 2d 22h')).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(HOUR);
    });
    expect(screen.getByText('Unlocks in 2d 21h')).toBeTruthy();
  });

  it('lets a wish be given up while it is still cooling down', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Give up' }));
    expect(props.onUpdate).toHaveBeenCalledWith({ ...sneakers, status: 'abandoned' });
  });

  it('deletes a wish after confirming', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Sneakers' }));
    expect(props.onDelete).toHaveBeenCalledWith('wish-1');
  });

  it('unlocks a wish whose cooldown ended while the app was closed', () => {
    const old = { ...sneakers, dateAdded: new Date(NOW - 80 * HOUR).toISOString() };
    const props = setup([old]);
    expect(props.onUpdate).toHaveBeenCalledWith({ ...old, status: 'unlocked' });
  });

  it('only adds a wish with a price above zero', () => {
    const props = setup([]);
    fireEvent.click(screen.getByRole('button', { name: 'Add a wish' }));
    fireEvent.change(screen.getByPlaceholderText('e.g. New Sneakers'), {
      target: { value: 'Headphones' },
    });
    const add = screen.getByRole('button', { name: 'Add to Wishlist' });
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '0' } });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByPlaceholderText('0.00'), { target: { value: '2499' } });
    fireEvent.click(add);
    expect(props.onAdd).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Headphones', amount: 2499, status: 'locked' })
    );
  });
});
