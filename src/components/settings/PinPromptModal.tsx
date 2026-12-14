import React, { useState } from 'react';
import { PinService, PIN_MAX_LENGTH, PIN_MIN_LENGTH } from '../../services/pinService';
import { pinErrorMessage } from '../../utils/pinMessages';

interface PinPromptModalProps {
  isOpen: boolean;
  /** Why the PIN is needed, such as "Enter your PIN to turn off App Lock." */
  message: string;
  onConfirmed: () => void;
  onClose: () => void;
}

/** Asks for the app PIN and calls onConfirmed only when it matches. */
export const PinPromptModal: React.FC<PinPromptModalProps> = ({
  isOpen,
  message,
  onConfirmed,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  if (!isOpen) return null;

  const close = () => {
    setPin('');
    setError('');
    onClose();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (checking || pin.length < PIN_MIN_LENGTH) return;
    setChecking(true);
    setError('');
    try {
      const result = await PinService.verifyPin(pin);
      if (result.ok) {
        setPin('');
        onConfirmed();
      } else {
        setError(pinErrorMessage(result));
        setPin('');
      }
    } catch {
      setError('Could not check the PIN. Try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <form
        onSubmit={handleSubmit}
        className="bg-gray-800 rounded-xl p-6 max-w-sm w-full border border-gray-700"
      >
        <h2 className="text-xl font-bold text-white mb-2">Enter PIN</h2>
        <p className="text-sm text-gray-400 mb-4">{message}</p>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          maxLength={PIN_MAX_LENGTH}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          className="w-full px-4 py-3 mb-3 bg-gray-700 border border-gray-600 rounded-lg text-white text-center text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-500"
          placeholder="••••"
          aria-label="PIN"
        />
        {error && (
          <p role="alert" className="text-sm text-red-300 mb-3">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={close}
            className="flex-1 py-3 bg-gray-700 hover:bg-gray-600 text-white font-semibold rounded-lg transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={checking || pin.length < PIN_MIN_LENGTH}
            className="flex-1 py-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-semibold rounded-lg transition-colors"
          >
            Confirm
          </button>
        </div>
      </form>
    </div>
  );
};
