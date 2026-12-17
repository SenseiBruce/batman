import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../types';

const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));

vi.mock('./secureStorageService', () => ({
  SecureStorageService: {
    get: vi.fn(async (key: string) => (store.has(key) ? structuredClone(store.get(key)) : null)),
    set: vi.fn(async (key: string, value: unknown) => {
      store.set(key, structuredClone(value));
    }),
  },
}));

import { AccountService } from './accountService';

const saved = () => store.get('accounts') as Account[];
const byName = (name: string) => saved().find((a) => a.name === name)!;

describe('AccountService', () => {
  beforeEach(() => store.clear());

  describe('createAccount', () => {
    it('makes the first account the default and trims the name', async () => {
      const first = await AccountService.createAccount('  HDFC  ', 'bank', 12000);
      const second = await AccountService.createAccount('Wallet', 'cash', 500);
      expect(first).toMatchObject({ name: 'HDFC', balance: 12000, isDefault: true, icon: '🏦' });
      expect(second.isDefault).toBe(false);
      expect(first.id).not.toBe(second.id);
      expect(saved()).toHaveLength(2);
    });

    it('gives distinct ids to accounts made in the same millisecond', async () => {
      const now = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
      const a = await AccountService.createAccount('A', 'bank', 0);
      const b = await AccountService.createAccount('B', 'bank', 0);
      now.mockRestore();
      expect(a.id).not.toBe(b.id);
    });

    it('rejects an empty name or a balance that is not a number', async () => {
      await expect(AccountService.createAccount('  ', 'bank', 0)).rejects.toThrow(
        'Enter an account name.'
      );
      await expect(AccountService.createAccount('HDFC', 'bank', NaN)).rejects.toThrow(
        'Enter a balance as a number.'
      );
      expect(store.has('accounts')).toBe(false);
    });
  });

  describe('performTransfer', () => {
    beforeEach(async () => {
      await AccountService.createAccount('HDFC', 'bank', 10000);
      await AccountService.createAccount('Cash', 'cash', 200);
    });

    it('moves money from one account to the other and keeps net worth', async () => {
      const result = await AccountService.performTransfer(
        byName('HDFC').id,
        byName('Cash').id,
        2000
      );
      expect(byName('HDFC').balance).toBe(8000);
      expect(byName('Cash').balance).toBe(2200);
      expect(result).toEqual(saved());
      expect(AccountService.calculateNetWorth(saved())).toBe(10200);
    });

    it('keeps balances to the paisa after many small transfers', async () => {
      for (let i = 0; i < 3; i++) {
        await AccountService.performTransfer(byName('HDFC').id, byName('Cash').id, 0.1);
      }
      expect(byName('Cash').balance).toBe(200.3);
      expect(byName('HDFC').balance).toBe(9999.7);
    });

    it('refuses the same account on both sides', async () => {
      const id = byName('HDFC').id;
      await expect(AccountService.performTransfer(id, id, 100)).rejects.toThrow(
        'Pick two different accounts.'
      );
    });

    it.each([0, -50, 0.004, NaN, Infinity])('refuses the amount %s', async (amount) => {
      await expect(
        AccountService.performTransfer(byName('HDFC').id, byName('Cash').id, amount)
      ).rejects.toThrow('Enter an amount of at least ₹0.01.');
      expect(byName('HDFC').balance).toBe(10000);
    });

    it('changes nothing when an account is missing', async () => {
      await expect(
        AccountService.performTransfer(byName('HDFC').id, 'acc-gone', 100)
      ).rejects.toThrow('That account no longer exists.');
      expect(byName('HDFC').balance).toBe(10000);
    });
  });

  describe('updateAccount', () => {
    beforeEach(async () => {
      await AccountService.createAccount('HDFC', 'bank', 10000);
      await AccountService.createAccount('Card', 'bank', 0);
    });

    it('renames, sets the balance and changes the type with its icon', async () => {
      await AccountService.updateAccount(byName('Card').id, {
        name: ' Amex ',
        type: 'credit_card',
        balance: -2500.456,
      });
      expect(byName('Amex')).toMatchObject({
        type: 'credit_card',
        icon: '💳',
        balance: -2500.46,
        isDefault: false,
      });
      expect(byName('HDFC').balance).toBe(10000);
    });

    it('moves the default to another account', async () => {
      await AccountService.updateAccount(byName('Card').id, { isDefault: true });
      expect(byName('Card').isDefault).toBe(true);
      expect(byName('HDFC').isDefault).toBe(false);
    });

    it('leaves the default alone when not asked to change it', async () => {
      await AccountService.updateAccount(byName('Card').id, { name: 'Card 2', isDefault: false });
      expect(byName('HDFC').isDefault).toBe(true);
    });

    it('rejects bad input and a missing account', async () => {
      await expect(AccountService.updateAccount(byName('HDFC').id, { name: '' })).rejects.toThrow(
        'Enter an account name.'
      );
      await expect(
        AccountService.updateAccount(byName('HDFC').id, { balance: Infinity })
      ).rejects.toThrow('Enter a balance as a number.');
      await expect(AccountService.updateAccount('acc-gone', { name: 'X' })).rejects.toThrow(
        'That account no longer exists.'
      );
    });
  });

  describe('deleteAccount', () => {
    it('removes an account and passes the default on', async () => {
      await AccountService.createAccount('HDFC', 'bank', 10000);
      await AccountService.createAccount('Cash', 'cash', 200);

      const left = await AccountService.deleteAccount(byName('HDFC').id);

      expect(left.map((a) => a.name)).toEqual(['Cash']);
      expect(byName('Cash').isDefault).toBe(true);
    });

    it('keeps the default when another account is deleted', async () => {
      await AccountService.createAccount('HDFC', 'bank', 10000);
      await AccountService.createAccount('Cash', 'cash', 200);
      await AccountService.createAccount('Paytm', 'wallet', 50);

      await AccountService.deleteAccount(byName('Cash').id);

      expect(saved().map((a) => [a.name, a.isDefault])).toEqual([
        ['HDFC', true],
        ['Paytm', false],
      ]);
    });

    it('refuses to delete the last account', async () => {
      const only = await AccountService.createAccount('Cash', 'cash', 0);
      await expect(AccountService.deleteAccount(only.id)).rejects.toThrow(
        'Keep at least one account.'
      );
      expect(saved()).toHaveLength(1);
    });

    it('ignores an account that is already gone', async () => {
      await AccountService.createAccount('Cash', 'cash', 0);
      await expect(AccountService.deleteAccount('acc-gone')).resolves.toHaveLength(1);
    });
  });
});
