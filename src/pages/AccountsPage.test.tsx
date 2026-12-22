import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Account } from '../types';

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

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className }: { children: React.ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../services/hapticService', () => ({
  HapticService: { success: vi.fn(), light: vi.fn(), error: vi.fn() },
}));
vi.mock('../services/secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(async (key: string) => (store.has(key) ? structuredClone(store.get(key)) : null)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, structuredClone(value));
    }),
  },
}));

import AccountsPage from './AccountsPage';

const account = (overrides: Partial<Account>): Account => ({
  id: 'a1',
  name: 'HDFC',
  type: 'bank',
  balance: 10000,
  color: '#3B82F6',
  icon: '🏦',
  ...overrides,
});

const saved = () => store.get('accounts') as Account[];
const byName = (name: string) => saved().find((a) => a.name === name);

async function renderWith(accounts: Account[]) {
  store.set('accounts', accounts);
  render(<AccountsPage onBack={vi.fn()} />);
  await screen.findByRole('button', { name: `Edit ${accounts[0].name}` });
}

describe('Accounts page', () => {
  beforeEach(() => store.clear());

  describe('transfer', () => {
    const two = [
      account({ id: 'a1', name: 'HDFC', balance: 10000, isDefault: true }),
      account({ id: 'a2', name: 'Cash', type: 'cash', balance: 200, icon: '💵' }),
    ];

    it('moves money between accounts and updates net worth on screen', async () => {
      await renderWith(two);
      fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
      expect(screen.getByLabelText('From')).toHaveValue('a1');
      expect(screen.getByLabelText('To')).toHaveValue('a2');

      fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '2500' } });
      fireEvent.click(screen.getByRole('button', { name: 'Transfer Now' }));

      await waitFor(() => expect(screen.queryByText('Transfer Funds')).not.toBeInTheDocument());
      expect(byName('HDFC')?.balance).toBe(7500);
      expect(byName('Cash')?.balance).toBe(2700);
      const cash = screen.getByRole('button', { name: 'Edit Cash' });
      expect(within(cash).getByText(/2,700|2700/)).toBeInTheDocument();
    });

    it('explains a bad amount and moves nothing', async () => {
      await renderWith(two);
      fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
      fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '-5' } });
      fireEvent.click(screen.getByRole('button', { name: 'Transfer Now' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Enter an amount of at least ₹0.01.'
      );
      expect(byName('HDFC')?.balance).toBe(10000);
    });

    it('refuses an amount that rounds to zero paise', async () => {
      await renderWith(two);
      fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
      fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '0.004' } });
      fireEvent.click(screen.getByRole('button', { name: 'Transfer Now' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Enter an amount of at least ₹0.01.'
      );
      expect(screen.getByText('Transfer Funds')).toBeInTheDocument();
      expect(byName('Cash')?.balance).toBe(200);
    });

    it('moves the other side away when From is set to the same account', async () => {
      await renderWith(two);
      fireEvent.click(screen.getByRole('button', { name: 'Transfer' }));
      fireEvent.change(screen.getByLabelText('From'), { target: { value: 'a2' } });
      expect(screen.getByLabelText('To')).toHaveValue('a1');
    });

    it('is not offered with a single account', async () => {
      await renderWith([account({ isDefault: true })]);
      expect(screen.queryByRole('button', { name: 'Transfer' })).not.toBeInTheDocument();
    });
  });

  describe('edit', () => {
    it('renames an account and sets its balance', async () => {
      await renderWith([account({ isDefault: true })]);
      fireEvent.click(screen.getByRole('button', { name: 'Edit HDFC' }));
      expect(screen.getByLabelText('Account Name')).toHaveValue('HDFC');
      expect(screen.getByLabelText('Current Balance')).toHaveValue(10000);

      fireEvent.change(screen.getByLabelText('Account Name'), {
        target: { value: 'HDFC Savings' },
      });
      fireEvent.change(screen.getByLabelText('Current Balance'), { target: { value: '12345.5' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

      await screen.findByRole('button', { name: 'Edit HDFC Savings' });
      expect(saved()).toEqual([
        expect.objectContaining({ id: 'a1', name: 'HDFC Savings', balance: 12345.5 }),
      ]);
    });

    it('shows a message for an empty name and keeps the form open', async () => {
      await renderWith([account({ isDefault: true })]);
      fireEvent.click(screen.getByRole('button', { name: 'Edit HDFC' }));
      fireEvent.change(screen.getByLabelText('Account Name'), { target: { value: ' ' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

      expect(screen.getByRole('alert')).toHaveTextContent('Enter an account name.');
      expect(byName('HDFC')).toBeDefined();
    });

    it('makes another account the default', async () => {
      await renderWith([
        account({ id: 'a1', name: 'HDFC', isDefault: true }),
        account({ id: 'a2', name: 'Cash', type: 'cash' }),
      ]);
      fireEvent.click(screen.getByRole('button', { name: 'Edit Cash' }));
      fireEvent.click(screen.getByLabelText('Make this the default account'));
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

      await waitFor(() => expect(byName('Cash')?.isDefault).toBe(true));
      expect(byName('HDFC')?.isDefault).toBe(false);
    });

    it('deletes an account after confirming', async () => {
      await renderWith([
        account({ id: 'a1', name: 'HDFC', isDefault: true }),
        account({ id: 'a2', name: 'Cash', type: 'cash' }),
      ]);
      fireEvent.click(screen.getByRole('button', { name: 'Edit HDFC' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }));
      expect(screen.getByText('Delete HDFC?')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

      await waitFor(() =>
        expect(screen.queryByRole('button', { name: 'Edit HDFC' })).not.toBeInTheDocument()
      );
      expect(saved()).toEqual([expect.objectContaining({ name: 'Cash', isDefault: true })]);
    });

    it('does not offer to delete the only account', async () => {
      await renderWith([account({ isDefault: true })]);
      fireEvent.click(screen.getByRole('button', { name: 'Edit HDFC' }));
      expect(screen.queryByRole('button', { name: 'Delete Account' })).not.toBeInTheDocument();
    });
  });

  describe('add', () => {
    it('adds an account with an empty balance as zero', async () => {
      await renderWith([account({ isDefault: true })]);
      fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
      fireEvent.change(screen.getByLabelText('Account Name'), { target: { value: 'Paytm' } });
      fireEvent.click(screen.getByRole('button', { name: 'wallet' }));
      fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

      await screen.findByRole('button', { name: 'Edit Paytm' });
      expect(byName('Paytm')).toMatchObject({ type: 'wallet', balance: 0, isDefault: false });
    });

    it('explains a missing name', async () => {
      await renderWith([account({ isDefault: true })]);
      fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
      fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
      expect(screen.getByRole('alert')).toHaveTextContent('Enter an account name.');
      expect(saved()).toHaveLength(1);
    });
  });
});
