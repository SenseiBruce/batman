import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className }: { children: React.ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
}));

vi.mock('../services/authService', () => ({
  AuthService: {
    isAvailable: vi.fn(),
    authenticate: vi.fn(),
  },
}));

vi.mock('../services/pinService', () => ({
  PIN_MIN_LENGTH: 4,
  PIN_MAX_LENGTH: 6,
  PinService: {
    hasPin: vi.fn(),
    verifyPin: vi.fn(),
  },
}));

import { LockScreen } from './LockScreen';
import { AuthService } from '../services/authService';
import { PinService } from '../services/pinService';

describe('LockScreen', () => {
  beforeEach(() => {
    vi.mocked(AuthService.isAvailable).mockReset();
    vi.mocked(AuthService.authenticate).mockReset();
    vi.mocked(PinService.hasPin).mockReset();
    vi.mocked(PinService.verifyPin).mockReset();
  });

  it('asks for the PIN when the phone has no biometrics', async () => {
    vi.mocked(AuthService.isAvailable).mockResolvedValue(false);
    vi.mocked(PinService.hasPin).mockResolvedValue(true);
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);

    const input = await screen.findByLabelText('App PIN');
    expect(screen.queryByText('Unlock with Biometrics')).toBeNull();
    expect(onUnlock).not.toHaveBeenCalled();
    expect(AuthService.authenticate).not.toHaveBeenCalled();

    vi.mocked(PinService.verifyPin).mockResolvedValue({ ok: true });
    fireEvent.change(input, { target: { value: '2580' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock with PIN' }));
    await waitFor(() => expect(onUnlock).toHaveBeenCalled());
    expect(PinService.verifyPin).toHaveBeenCalledWith('2580');
  });

  it('shows an error and stays locked after a wrong PIN', async () => {
    vi.mocked(AuthService.isAvailable).mockResolvedValue(false);
    vi.mocked(PinService.hasPin).mockResolvedValue(true);
    vi.mocked(PinService.verifyPin).mockResolvedValue({
      ok: false,
      reason: 'wrong',
      attemptsLeft: 1,
    });
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);

    fireEvent.change(await screen.findByLabelText('App PIN'), { target: { value: '0000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock with PIN' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('1 try left');
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('tries biometrics first and offers the PIN if that is cancelled', async () => {
    vi.mocked(AuthService.isAvailable).mockResolvedValue(true);
    vi.mocked(AuthService.authenticate).mockResolvedValue(false);
    vi.mocked(PinService.hasPin).mockResolvedValue(true);
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);

    await waitFor(() => expect(AuthService.authenticate).toHaveBeenCalled());
    expect(await screen.findByLabelText('App PIN')).toBeTruthy();
    expect(screen.getByText('Unlock with Biometrics')).toBeTruthy();
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('unlocks straight away with no biometrics and no PIN, as before', async () => {
    vi.mocked(AuthService.isAvailable).mockResolvedValue(false);
    vi.mocked(PinService.hasPin).mockResolvedValue(false);
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);
    await waitFor(() => expect(onUnlock).toHaveBeenCalled());
  });
});

describe('LockScreen when the lock settings cannot be read', () => {
  it('stays locked and offers to try again', async () => {
    vi.mocked(AuthService.isAvailable).mockResolvedValue(false);
    vi.mocked(PinService.hasPin).mockRejectedValueOnce(new Error('storage down'));
    const onUnlock = vi.fn();
    render(<LockScreen onUnlock={onUnlock} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not read the lock settings.');
    expect(onUnlock).not.toHaveBeenCalled();

    vi.mocked(PinService.hasPin).mockResolvedValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('App PIN')).toBeTruthy();
    expect(onUnlock).not.toHaveBeenCalled();
  });
});
