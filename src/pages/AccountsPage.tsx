import React, { useState, useEffect } from 'react';
import { Account, AccountType } from '../types';
import { useCurrency } from '../contexts/CurrencyContext';
import { AccountService } from '../services/accountService';
import { HapticService } from '../services/hapticService';
import { formatAccountsSummary } from '../utils/accountsSummary';
import { TransferModal } from '../components/TransferModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { motion, AnimatePresence } from 'framer-motion';

interface AccountsPageProps {
  onBack: () => void;
}

const ACCOUNT_TYPES: AccountType[] = ['bank', 'cash', 'credit_card', 'wallet'];

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : 'Something went wrong. Try again.';

const AccountsPage: React.FC<AccountsPageProps> = ({ onBack }) => {
  const { formatExactAmount } = useCurrency();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [netWorth, setNetWorth] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadAccounts();
  }, []);

  const showAccounts = (accs: Account[]) => {
    setAccounts(accs);
    setNetWorth(AccountService.calculateNetWorth(accs));
  };

  const loadAccounts = async () => {
    showAccounts(await AccountService.getAccounts());
  };

  const handleAddAccount = async (name: string, type: AccountType, balance: number) => {
    await AccountService.createAccount(name, type, balance);
    await loadAccounts();
    setShowAddModal(false);
    HapticService.success();
  };

  const handleTransfer = async (sourceId: string, destId: string, amount: number) => {
    showAccounts(await AccountService.performTransfer(sourceId, destId, amount));
    HapticService.success();
  };

  const handleSaveAccount = async (
    id: string,
    changes: { name: string; type: AccountType; balance: number; isDefault: boolean }
  ) => {
    showAccounts(await AccountService.updateAccount(id, changes));
    setEditing(null);
    HapticService.success();
  };

  const handleDeleteAccount = async (id: string) => {
    showAccounts(await AccountService.deleteAccount(id));
    setEditing(null);
    HapticService.success();
  };

  return (
    <div className="pb-24 pt-6 px-4 max-w-lg mx-auto min-h-screen bg-gray-900">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center">
          <button
            onClick={onBack}
            aria-label="Back"
            className="mr-4 p-2 bg-gray-800 rounded-xl text-gray-400 hover:text-white"
          >
            ←
          </button>
          <h1 className="text-2xl font-bold text-white">Accounts</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(formatAccountsSummary(accounts, netWorth, formatExactAmount));
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                /* clipboard may be unavailable in tests */
              }
            }}
            className="px-3 py-2 bg-gray-800 rounded-xl text-gray-200 text-sm hover:text-white"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          {accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowTransfer(true)}
              className="px-3 py-2 bg-gray-800 rounded-xl text-blue-300 text-sm hover:text-white"
            >
              Transfer
            </button>
          )}
          <button
            onClick={() => setShowAddModal(true)}
            className="p-2 bg-blue-600 rounded-xl text-white hover:bg-blue-500"
          >
            + Add
          </button>
        </div>
      </div>

      {/* Net Worth Card */}
      <div className="bg-gradient-to-br from-blue-900 to-gray-800 p-6 rounded-2xl mb-6 shadow-lg border border-blue-800/50">
        <p className="text-blue-200 text-sm font-medium mb-1">Total Net Worth</p>
        <h2 className="text-3xl font-bold text-white">{formatExactAmount(netWorth)}</h2>
      </div>

      {/* Accounts List */}
      <div className="space-y-4">
        {accounts.map((acc) => (
          <motion.div
            key={acc.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <button
              type="button"
              onClick={() => setEditing(acc)}
              aria-label={`Edit ${acc.name}`}
              className="w-full text-left bg-gray-800 p-4 rounded-xl flex items-center justify-between border border-gray-700 hover:border-gray-500"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full flex items-center justify-center text-2xl bg-gray-700/50">
                  {acc.icon}
                </div>
                <div>
                  <p className="text-white font-medium">{acc.name}</p>
                  <p className="text-gray-400 text-xs capitalize">
                    {acc.type.replace('_', ' ')}
                    {acc.isDefault ? ' · default' : ''}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className={`font-bold text-lg ${acc.balance < 0 ? 'text-red-400' : 'text-white'}`}>
                  {formatExactAmount(acc.balance)}
                </p>
              </div>
            </button>
          </motion.div>
        ))}

        {accounts.length === 0 && (
          <div className="text-center py-10 text-gray-500">
            <p>No accounts yet.</p>
            <p className="text-sm">Add an account to start tracking.</p>
          </div>
        )}
      </div>

      {/* Add Account Modal */}
      <AnimatePresence>
        {showAddModal && (
          <AccountFormModal
            title="Add Account"
            submitLabel="Create Account"
            onClose={() => setShowAddModal(false)}
            onSubmit={({ name, type, balance }) => handleAddAccount(name, type, balance)}
          />
        )}
      </AnimatePresence>

      {/* Edit Account Modal */}
      <AnimatePresence>
        {editing && (
          <AccountFormModal
            key={editing.id}
            title="Edit Account"
            submitLabel="Save Changes"
            account={editing}
            canDelete={accounts.length > 1}
            onClose={() => setEditing(null)}
            onSubmit={(changes) => handleSaveAccount(editing.id, changes)}
            onDelete={() => handleDeleteAccount(editing.id)}
          />
        )}
      </AnimatePresence>

      <TransferModal
        isOpen={showTransfer}
        accounts={accounts}
        onClose={() => setShowTransfer(false)}
        onTransfer={handleTransfer}
      />
    </div>
  );
};

interface AccountFormValues {
  name: string;
  type: AccountType;
  balance: number;
  isDefault: boolean;
}

interface AccountFormModalProps {
  title: string;
  submitLabel: string;
  /** The account being edited; leave out to add a new one. */
  account?: Account;
  canDelete?: boolean;
  onClose: () => void;
  /** Throw an Error with a message to show it in the form. */
  onSubmit: (values: AccountFormValues) => Promise<void>;
  onDelete?: () => Promise<void>;
}

const AccountFormModal: React.FC<AccountFormModalProps> = ({
  title,
  submitLabel,
  account,
  canDelete,
  onClose,
  onSubmit,
  onDelete,
}) => {
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'bank');
  const [balance, setBalance] = useState(account ? String(account.balance) : '');
  const [isDefault, setIsDefault] = useState(!!account?.isDefault);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    }
  };

  const handleSubmit = () => {
    if (!name.trim()) {
      setError('Enter an account name.');
      return;
    }
    // An empty balance means the account starts at zero.
    const value = balance.trim() === '' ? 0 : Number(balance);
    if (!Number.isFinite(value)) {
      setError('Enter a balance as a number.');
      return;
    }
    run(() => onSubmit({ name, type, balance: value, isDefault }));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50">
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        className="bg-gray-900 w-full max-w-lg rounded-t-3xl p-6 pb-12"
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold text-white">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-white">
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="account-name" className="block text-gray-400 text-sm mb-1">
              Account Name
            </label>
            <input
              id="account-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. HDFC Bank"
              className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:border-blue-500 outline-none"
            />
          </div>

          <div>
            <p className="block text-gray-400 text-sm mb-1">Type</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Account type">
              {ACCOUNT_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={type === t}
                  onClick={() => setType(t)}
                  className={`p-2 rounded-lg text-sm font-medium capitalize border ${
                    type === t
                      ? 'bg-blue-600/20 border-blue-500 text-blue-400'
                      : 'bg-gray-800 border-gray-700 text-gray-400'
                  }`}
                >
                  {t.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="account-balance" className="block text-gray-400 text-sm mb-1">
              Current Balance
            </label>
            <input
              id="account-balance"
              type="number"
              inputMode="decimal"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              placeholder="0.00"
              className="w-full bg-gray-800 border border-gray-700 rounded-xl p-3 text-white focus:border-blue-500 outline-none"
            />
            {type === 'credit_card' && (
              <p className="text-xs text-gray-500 mt-1">Enter money owed as a negative number.</p>
            )}
          </div>

          {account && !account.isDefault && (
            <label className="flex items-center gap-2 text-sm text-gray-300">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              Make this the default account
            </label>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            onClick={handleSubmit}
            className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold mt-4"
          >
            {submitLabel}
          </button>

          {account && onDelete && canDelete && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full py-3 text-red-400 hover:bg-red-900/20 rounded-xl font-medium"
            >
              Delete Account
            </button>
          )}
        </div>
      </motion.div>

      <ConfirmDialog
        isOpen={confirmDelete}
        title={`Delete ${account?.name ?? 'account'}?`}
        message="The account and its balance are removed. Your transactions stay."
        confirmText="Delete"
        confirmVariant="danger"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (onDelete) run(onDelete);
        }}
      />
    </div>
  );
};

export default AccountsPage;
