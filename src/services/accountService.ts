import { Account, AccountType } from '../types';
import { SecureStorageService } from './secureStorageService';

const ACCOUNTS_KEY = 'accounts';

/** Round to paise so repeated transfers do not drift (0.1 + 0.2). */
const toPaise = (n: number) => Math.round(n * 100) / 100;

function checkName(name: string): string {
    const clean = name.trim();
    if (!clean) {
        throw new Error('Enter an account name.');
    }
    return clean;
}

function checkBalance(balance: number): number {
    if (!Number.isFinite(balance)) {
        throw new Error('Enter a balance as a number.');
    }
    return toPaise(balance);
}

export class AccountService {

    /**
     * Get all accounts
     */
    static async getAccounts(): Promise<Account[]> {
        const accounts = await SecureStorageService.get<Account[]>(ACCOUNTS_KEY);
        return accounts || [];
    }

    /**
     * Save accounts
     */
    static async saveAccounts(accounts: Account[]): Promise<void> {
        await SecureStorageService.set(ACCOUNTS_KEY, accounts);
    }

    /**
     * Create a new account
     */
    static async createAccount(name: string, type: AccountType, initialBalance: number): Promise<Account> {
        const accounts = await this.getAccounts();
        const cleanName = checkName(name);
        const balance = checkBalance(initialBalance);

        const newAccount: Account = {
            id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: cleanName,
            type,
            balance,
            color: this.getAccountColor(type),
            icon: this.getAccountIcon(type),
            isDefault: accounts.length === 0 // First account is default
        };

        const updatedAccounts = [...accounts, newAccount];
        await this.saveAccounts(updatedAccounts);
        return newAccount;
    }

    /**
     * Update account balance
     */
    static async updateAccountBalance(accountId: string, amount: number, isCredit: boolean): Promise<void> {
        const accounts = await this.getAccounts();
        const updatedAccounts = accounts.map(acc => {
            if (acc.id === accountId) {
                const newBalance = isCredit ? acc.balance + amount : acc.balance - amount;
                return { ...acc, balance: newBalance };
            }
            return acc;
        });
        await this.saveAccounts(updatedAccounts);
    }

    /**
     * Perform a transfer between accounts
     */
    static async performTransfer(
        sourceId: string,
        destId: string,
        amount: number
    ): Promise<Account[]> {
        if (sourceId === destId) {
            throw new Error('Pick two different accounts.');
        }
        const value = Number.isFinite(amount) ? toPaise(amount) : 0;
        if (value <= 0) {
            // Also catches amounts under half a paisa, which round to nothing.
            throw new Error('Enter an amount of at least ₹0.01.');
        }
        const accounts = await this.getAccounts();
        if (!accounts.some(a => a.id === sourceId) || !accounts.some(a => a.id === destId)) {
            throw new Error('That account no longer exists.');
        }
        const updatedAccounts = accounts.map(acc => {
            if (acc.id === sourceId) {
                return { ...acc, balance: toPaise(acc.balance - value) };
            }
            if (acc.id === destId) {
                return { ...acc, balance: toPaise(acc.balance + value) };
            }
            return acc;
        });
        await this.saveAccounts(updatedAccounts);
        return updatedAccounts;
    }

    /**
     * Rename an account, change its type, set its balance, or make it the default.
     */
    static async updateAccount(
        id: string,
        changes: { name?: string; type?: AccountType; balance?: number; isDefault?: boolean }
    ): Promise<Account[]> {
        const accounts = await this.getAccounts();
        if (!accounts.some(a => a.id === id)) {
            throw new Error('That account no longer exists.');
        }
        const name = changes.name === undefined ? undefined : checkName(changes.name);
        const balance = changes.balance === undefined ? undefined : checkBalance(changes.balance);

        const updatedAccounts = accounts.map(acc => {
            if (acc.id !== id) {
                return changes.isDefault ? { ...acc, isDefault: false } : acc;
            }
            const type = changes.type ?? acc.type;
            return {
                ...acc,
                name: name ?? acc.name,
                balance: balance ?? acc.balance,
                type,
                color: this.getAccountColor(type),
                icon: this.getAccountIcon(type),
                isDefault: changes.isDefault ? true : acc.isDefault,
            };
        });
        await this.saveAccounts(updatedAccounts);
        return updatedAccounts;
    }

    /**
     * Delete an account. The last account cannot be deleted, and when the
     * default goes, the first remaining account becomes the default.
     */
    static async deleteAccount(id: string): Promise<Account[]> {
        const accounts = await this.getAccounts();
        const target = accounts.find(a => a.id === id);
        if (!target) {
            return accounts;
        }
        if (accounts.length === 1) {
            throw new Error('Keep at least one account.');
        }
        let remaining = accounts.filter(a => a.id !== id);
        if (target.isDefault || !remaining.some(a => a.isDefault)) {
            remaining = remaining.map((a, i) => ({ ...a, isDefault: i === 0 }));
        }
        await this.saveAccounts(remaining);
        return remaining;
    }

    /**
     * Calculate Net Worth
     */
    static calculateNetWorth(accounts: Account[]): number {
        return accounts.reduce((total, acc) => {
            // Credit cards are liabilities (negative net worth contribution if they have positive balance representing debt)
            // However, usually credit card balance in apps represents "Available Limit" or "Outstanding Debt".
            // Let's assume balance represents "Current Funds" for assets and "Outstanding Debt" for liabilities.
            // Actually, standard practice: 
            // Bank/Cash: Positive Balance = Asset
            // Credit Card: Positive Balance usually means Debt (Liability) in expense trackers? 
            // OR Negative Balance means Debt?
            // Let's stick to: Positive number = Money you have. Negative number = Money you owe.
            // So for Credit Card, if you owe 5000, balance should be -5000.
            return total + acc.balance;
        }, 0);
    }

    /**
     * Get default account
     */
    static async getDefaultAccount(): Promise<Account | null> {
        const accounts = await this.getAccounts();
        return accounts.find(a => a.isDefault) || accounts[0] || null;
    }

    /**
     * Helper to get color based on type
     */
    private static getAccountColor(type: AccountType): string {
        switch (type) {
            case 'bank': return '#3B82F6'; // Blue
            case 'cash': return '#10B981'; // Green
            case 'credit_card': return '#EF4444'; // Red
            case 'wallet': return '#F59E0B'; // Amber
            default: return '#6B7280';
        }
    }

    /**
     * Helper to get icon based on type
     */
    private static getAccountIcon(type: AccountType): string {
        switch (type) {
            case 'bank': return '🏦';
            case 'cash': return '💵';
            case 'credit_card': return '💳';
            case 'wallet': return '👛';
            default: return '💰';
        }
    }
}
