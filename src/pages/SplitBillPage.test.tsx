import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Friend, SplitExpense } from '../types';

vi.mock('../contexts/CurrencyContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../contexts/CurrencyContext')>();
  return {
    ...actual,
    useCurrency: () => ({
      currencyCode: 'INR',
      currencySymbol: '₹',
      setCurrency: async () => {},
      formatAmount: (n: number) => actual.formatMoney(n, 'INR'),
      formatExactAmount: (n: number) => actual.formatMoney(n, 'INR', 2),
    }),
  };
});

const { store, shareText, toast } = vi.hoisted(() => ({
  store: new Map<string, unknown>(),
  shareText: vi.fn(async (_text: string, _title: string) => 'shared'),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className }: { children: React.ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'web' } }));
vi.mock('react-hot-toast', () => ({ default: toast }));
vi.mock('../services/hapticService', () => ({
  HapticService: { light: vi.fn(), success: vi.fn(), selectionChanged: vi.fn() },
}));
vi.mock('../services/shareService', () => ({ shareText }));
vi.mock('../services/secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(async (key: string) => (store.has(key) ? store.get(key) : null)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value);
    }),
    remove: vi.fn(async (key: string) => {
      store.delete(key);
    }),
  },
}));

// Made-up people and amounts.
const split: SplitExpense = {
  id: 's1',
  transactionId: 't1',
  totalAmount: 900,
  paidBy: 'me',
  splitType: 'equal',
  createdDate: '2026-08-01',
  isSettled: false,
  notes: 'Friday dinner',
  participants: [
    { id: 'f1', name: 'Asha Rao', amount: 450, paid: false },
    { id: 'f2', name: 'Dev', amount: 450, paid: true },
  ],
};
const extraSplits: SplitExpense[] = [];
const friends: Friend[] = [
  { id: 'f1', name: 'Asha Rao', totalOwed: 450, totalOwing: 0, addedDate: '2026-08-01' },
  { id: 'f3', name: 'Mira', totalOwed: 0, totalOwing: 200, addedDate: '2026-08-01' },
];

vi.mock('../services/splitStorageService', () => ({
  SplitStorageService: {
    getSplitExpenses: vi.fn(async () => [split, ...extraSplits]),
    getFriends: vi.fn(async () => friends),
    updateSplitExpense: vi.fn(),
    updateFriendBalances: vi.fn(),
  },
}));

import SplitBillPage from './SplitBillPage';

describe('SplitBillPage reminders', () => {
  beforeEach(() => {
    store.clear();
    shareText.mockClear();
    extraSplits.length = 0;
    toast.success.mockClear();
    toast.error.mockClear();
  });

  it('shares a reminder for an unpaid share of my split', async () => {
    render(<SplitBillPage onCreateSplit={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remind Asha Rao' }));
    await waitFor(() => expect(shareText).toHaveBeenCalled());
    const [text, title] = shareText.mock.calls[0];
    expect(text).toContain('Hi Asha, a quick reminder about ₹450 for Friday dinner.');
    expect(text).not.toContain('upi://');
    expect(title).toBe('Reminder for Asha Rao');
  });

  it('includes a pay link once a UPI ID is saved', async () => {
    render(<SplitBillPage onCreateSplit={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add UPI ID' }));
    fireEvent.change(screen.getByLabelText('Your UPI ID'), { target: { value: 'me.test@okbank' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText('me.test@okbank');
    expect(store.get('my_upi_id')).toBe('me.test@okbank');

    fireEvent.click(screen.getByRole('button', { name: 'Remind Asha Rao' }));
    await waitFor(() => expect(shareText).toHaveBeenCalled());
    expect(shareText.mock.calls[0][0]).toContain('upi://pay?pa=me.test%40okbank');
  });

  it('refuses text that is not a UPI ID', async () => {
    render(<SplitBillPage onCreateSplit={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add UPI ID' }));
    fireEvent.change(screen.getByLabelText('Your UPI ID'), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(store.has('my_upi_id')).toBe(false);
  });

  it('offers Remind only to friends who owe me', async () => {
    render(<SplitBillPage onCreateSplit={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Friends/ }));
    expect(await screen.findByRole('button', { name: 'Remind Asha Rao' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remind Mira' })).toBeNull();
  });

  it('reminds a friend of every unpaid share, not only the first split', async () => {
    extraSplits.push({
      ...split,
      id: 's2',
      transactionId: 't2',
      totalAmount: 600,
      notes: 'Cab',
      participants: [{ id: 'p-new', name: 'Asha Rao', amount: 300, paid: false }],
    });
    render(<SplitBillPage onCreateSplit={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Friends/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remind Asha Rao' }));
    await waitFor(() => expect(shareText).toHaveBeenCalled());
    expect(shareText.mock.calls[0][0]).toContain('₹750');
  });
});
