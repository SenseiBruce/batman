import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../../services/pinService', () => ({
  PIN_MIN_LENGTH: 4,
  PIN_MAX_LENGTH: 6,
  PinService: { verifyPin: vi.fn() },
}));

import { PinPromptModal } from './PinPromptModal';
import { PinService } from '../../services/pinService';

describe('PinPromptModal', () => {
  beforeEach(() => vi.mocked(PinService.verifyPin).mockReset());

  it('confirms only with the right PIN', async () => {
    const onConfirmed = vi.fn();
    vi.mocked(PinService.verifyPin).mockResolvedValueOnce({
      ok: false,
      reason: 'wrong',
      attemptsLeft: 4,
    });
    render(
      <PinPromptModal
        isOpen
        message="Enter your PIN."
        onConfirmed={onConfirmed}
        onClose={vi.fn()}
      />
    );

    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '0000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('4 tries left');
    expect(onConfirmed).not.toHaveBeenCalled();

    vi.mocked(PinService.verifyPin).mockResolvedValueOnce({ ok: true });
    fireEvent.change(screen.getByLabelText('PIN'), { target: { value: '2580' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onConfirmed).toHaveBeenCalled());
  });

  it('closes from Cancel without checking', () => {
    const onClose = vi.fn();
    render(
      <PinPromptModal isOpen message="Enter your PIN." onConfirmed={vi.fn()} onClose={onClose} />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(PinService.verifyPin).not.toHaveBeenCalled();
  });
});
