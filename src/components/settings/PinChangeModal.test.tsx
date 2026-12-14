import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PinChangeModal } from './PinChangeModal';

vi.mock('../../services/pinService', () => ({
  PIN_MIN_LENGTH: 4,
  PinService: {
    hasPin: vi.fn(),
    changePin: vi.fn(),
  },
}));

import { PinService } from '../../services/pinService';

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('PinChangeModal', () => {
  beforeEach(() => {
    vi.mocked(PinService.changePin).mockReset();
    vi.mocked(PinService.hasPin).mockResolvedValue(true);
    vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  });

  it('rejects PINs shorter than 4 digits', async () => {
    render(<PinChangeModal isOpen onClose={vi.fn()} />);
    await screen.findByLabelText('Current PIN');
    type('New PIN', '12');
    type('Confirm New PIN', '12');
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }));
    expect(await screen.findByText('PIN must be at least 4 digits')).toBeTruthy();
    expect(PinService.changePin).not.toHaveBeenCalled();
  });

  it('rejects mismatched PINs', async () => {
    render(<PinChangeModal isOpen onClose={vi.fn()} />);
    await screen.findByLabelText('Current PIN');
    type('New PIN', '1234');
    type('Confirm New PIN', '9999');
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }));
    expect(await screen.findByText('New PINs do not match')).toBeTruthy();
  });

  it('closes after a successful PIN change', async () => {
    vi.mocked(PinService.changePin).mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    const onSaved = vi.fn();
    render(<PinChangeModal isOpen onClose={onClose} onSaved={onSaved} />);
    await screen.findByLabelText('Current PIN');
    type('Current PIN', '1111');
    type('New PIN', '2222');
    type('Confirm New PIN', '2222');
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(PinService.changePin).toHaveBeenCalledWith('1111', '2222');
    expect(onSaved).toHaveBeenCalled();
  });

  it('shows how many tries are left after a wrong current PIN', async () => {
    vi.mocked(PinService.changePin).mockResolvedValue({
      ok: false,
      reason: 'wrong',
      attemptsLeft: 3,
    });
    const onClose = vi.fn();
    render(<PinChangeModal isOpen onClose={onClose} />);
    await screen.findByLabelText('Current PIN');
    type('Current PIN', '0000');
    type('New PIN', '2222');
    type('Confirm New PIN', '2222');
    fireEvent.click(screen.getByRole('button', { name: 'Change PIN' }));
    expect(await screen.findByText('Wrong PIN. 3 tries left before a short pause.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('sets a first PIN without asking for a current one', async () => {
    vi.mocked(PinService.hasPin).mockResolvedValue(false);
    vi.mocked(PinService.changePin).mockResolvedValue({ ok: true });
    const onClose = vi.fn();
    render(<PinChangeModal isOpen onClose={onClose} />);
    const button = await screen.findByRole('button', { name: 'Set PIN' });
    expect(screen.queryByLabelText('Current PIN')).toBeNull();
    type('New PIN', '4826');
    type('Confirm New PIN', '4826');
    fireEvent.click(button);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(PinService.changePin).toHaveBeenCalledWith('', '4826');
  });
});
