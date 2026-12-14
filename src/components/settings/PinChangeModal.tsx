import React, { useEffect, useState } from 'react';
import { PinService, PIN_MIN_LENGTH } from '../../services/pinService';
import { pinErrorMessage } from '../../utils/pinMessages';

interface PinChangeModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called after a PIN is saved. */
  onSaved?: () => void;
}

export const PinChangeModal: React.FC<PinChangeModalProps> = ({ isOpen, onClose, onSaved }) => {
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    PinService.hasPin()
      .then((value) => {
        if (!cancelled) setHasPin(value);
      })
      .catch(() => {
        if (!cancelled) setHasPin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;
  const settingFirstPin = hasPin === false;
  const title = settingFirstPin ? 'Set PIN' : 'Change PIN';

  const reset = () => {
    setOldPin('');
    setNewPin('');
    setConfirmNewPin('');
    setError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleChangePin = async () => {
    setError('');
    if (hasPin === null || saving) return;
    if (newPin.length < PIN_MIN_LENGTH) {
      setError(`PIN must be at least ${PIN_MIN_LENGTH} digits`);
      return;
    }
    if (newPin !== confirmNewPin) {
      setError('New PINs do not match');
      return;
    }
    if (hasPin && !oldPin) {
      setError('Enter your current PIN');
      return;
    }
    setSaving(true);
    try {
      const result = await PinService.changePin(oldPin, newPin);
      if (result.ok) {
        alert(settingFirstPin ? 'PIN set.' : 'PIN changed.');
        onSaved?.();
        handleClose();
      } else {
        setError(pinErrorMessage(result));
      }
    } catch {
      setError('Failed to save PIN');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
      <div className="bg-gray-800 rounded-xl p-6 max-w-sm w-full border border-gray-700">
        <h2 className="text-xl font-bold text-white mb-4">{title}</h2>
        {error && (
          <div className="mb-4 p-3 bg-red-500/20 border border-red-500 rounded-lg text-red-200 text-sm">
            {error}
          </div>
        )}
        <div className="space-y-4">
          {hasPin && (
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-2">Current PIN</label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={oldPin}
                onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
                className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white text-center text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-500"
                placeholder="••••"
                aria-label="Current PIN"
              />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">New PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white text-center text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="••••"
              aria-label="New PIN"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Confirm New PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white text-center text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="••••"
              aria-label="Confirm New PIN"
            />
          </div>
          <div className="flex gap-3 mt-6">
            <button
              onClick={handleClose}
              className="flex-1 py-3 bg-gray-700 hover:bg-gray-600 text-white font-semibold rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleChangePin}
              disabled={hasPin === null || saving}
              className="flex-1 py-3 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-semibold rounded-lg transition-colors"
            >
              {title}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
