import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SplitExpense } from '../types';

const { updateSplitExpense, updateFriendBalances, shareText, toast } = vi.hoisted(() => ({
  updateSplitExpense: vi.fn(async (_split: unknown) => undefined),
  updateFriendBalances: vi.fn(async () => undefined),
  shareText: vi.fn(async (_text: string, _title: string) => 'copied'),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../services/splitStorageService', () => ({
  SplitStorageService: { updateSplitExpense, updateFriendBalances },
}));
vi.mock('../services/hapticService', () => ({
  HapticService: { light: vi.fn(), success: vi.fn() },
}));
vi.mock('../services/shareService', () => ({ shareText }));
vi.mock('react-hot-toast', () => ({ default: toast }));

import SettleUpPanel from './SettleUpPanel';

// Made-up people and amounts.
const splits: SplitExpense[] = [
  {
    id: 's1',
    transactionId: 't1',
    totalAmount: 900,
    paidBy: 'me',
    splitType: 'equal',
    createdDate: '2026-12-01',
    isSettled: false,
    participants: [
      { id: 'a1', name: 'Asha Rao', amount: 450, paid: false },
      { id: 'd1', name: 'Dev', amount: 450, paid: false },
    ],
  },
  {
    id: 's2',
    transactionId: 't2',
    totalAmount: 300,
    paidBy: 'me',
    splitType: 'equal',
    createdDate: '2026-12-02',
    isSettled: false,
    participants: [{ id: 'a2', name: 'Asha Rao', amount: 300, paid: false }],
  },
];

describe('SettleUpPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    updateSplitExpense.mockClear();
    updateFriendBalances.mockClear();
    shareText.mockClear();
    toast.success.mockClear();
  });

  it('shows nothing when no one owes anything', () => {
    const { container } = render(<SettleUpPanel splits={[]} onChanged={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });

  it('adds up each person across splits', () => {
    render(<SettleUpPanel splits={splits} onChanged={vi.fn()} formatAmount={(n) => `$${n}`} />);
    expect(screen.getByText('pays you $750 · 2 shares')).toBeTruthy();
    expect(screen.getByText('pays you $450 · 1 share')).toBeTruthy();
  });

  it("marks all of a friend's shares paid after a confirm", async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const onChanged = vi.fn();
    render(<SettleUpPanel splits={splits} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole('button', { name: 'Settle up with Asha Rao' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(confirm.mock.calls[0][0]).toBe(
      'Settle up with Asha Rao? Asha Rao owes you ₹750 in all. This marks 2 unpaid shares as paid.',
    );
    expect(updateSplitExpense).toHaveBeenCalledTimes(2);
    const saved = updateSplitExpense.mock.calls.map((c) => c[0] as SplitExpense);
    expect(saved[0].participants.map((p) => p.paid)).toEqual([true, false]);
    expect(saved[0].isSettled).toBe(false);
    expect(saved[1].isSettled).toBe(true);
    expect(updateFriendBalances).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Settled up with Asha Rao.');
  });

  it('changes nothing when the confirm is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const onChanged = vi.fn();
    render(<SettleUpPanel splits={splits} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole('button', { name: 'Settle up with Dev' }));
    expect(updateSplitExpense).not.toHaveBeenCalled();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('shares a summary of who pays whom', async () => {
    render(<SettleUpPanel splits={splits} onChanged={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share summary' }));
    await waitFor(() => expect(shareText).toHaveBeenCalled());
    expect(shareText.mock.calls[0]).toEqual([
      'Settle-up\n- Asha Rao pays me ₹750\n- Dev pays me ₹450\nOverall I get back ₹1,200.',
      'Settle-up',
    ]);
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Settle-up copied. Paste it in a chat.'),
    );
  });
});
