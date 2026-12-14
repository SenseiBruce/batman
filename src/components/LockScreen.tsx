import React, { useCallback, useEffect, useState } from 'react';
import { AuthService } from '../services/authService';
import { PinService, PIN_MAX_LENGTH, PIN_MIN_LENGTH } from '../services/pinService';
import { pinErrorMessage } from '../utils/pinMessages';
import { motion } from 'framer-motion';

interface LockScreenProps {
    onUnlock: () => void;
}

export const LockScreen: React.FC<LockScreenProps> = ({ onUnlock }) => {
    const [biometricAvailable, setBiometricAvailable] = useState(false);
    const [pinSet, setPinSet] = useState(false);
    const [pin, setPin] = useState('');
    const [error, setError] = useState('');
    const [checking, setChecking] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);

    const handleBiometric = useCallback(async () => {
        const success = await AuthService.authenticate();
        if (success) {
            onUnlock();
        }
    }, [onUnlock]);

    const start = useCallback(async (isCancelled: () => boolean = () => false) => {
        setLoadFailed(false);
        let available = false;
        let hasPin = false;
        try {
            [available, hasPin] = await Promise.all([
                AuthService.isAvailable(),
                PinService.hasPin(),
            ]);
        } catch {
            // Fail closed: if the lock settings cannot be read, stay locked.
            if (!isCancelled()) setLoadFailed(true);
            return;
        }
        if (isCancelled()) return;
        setBiometricAvailable(available);
        setPinSet(hasPin);
        if (available) {
            // Auto-trigger biometrics on mount
            await handleBiometric();
        } else if (!hasPin) {
            // No biometrics and no PIN: nothing to check, as before.
            onUnlock();
        }
    }, [handleBiometric, onUnlock]);

    useEffect(() => {
        let cancelled = false;
        start(() => cancelled);
        return () => {
            cancelled = true;
        };
    }, []);

    const handlePinSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (checking || pin.length < PIN_MIN_LENGTH) return;
        setChecking(true);
        setError('');
        try {
            const result = await PinService.verifyPin(pin);
            if (result.ok) {
                onUnlock();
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
        <div className="fixed inset-0 z-[100] bg-gray-900 flex flex-col items-center justify-center p-6">
            <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="text-center w-full max-w-xs"
            >
                <div className="w-24 h-24 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto mb-6">
                    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-blue-500">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                        <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                    </svg>
                </div>

                <h1 className="text-2xl font-bold text-white mb-2">Jarvis Locked</h1>
                <p className="text-gray-400 mb-8">Authentication required to access your finances</p>

                {loadFailed && (
                    <div className="mb-4">
                        <p role="alert" className="text-sm text-red-300 mb-3">Could not read the lock settings.</p>
                        <button
                            onClick={() => start()}
                            className="w-full py-4 bg-gray-700 hover:bg-gray-600 text-white rounded-xl font-bold text-lg"
                        >
                            Try again
                        </button>
                    </div>
                )}

                {pinSet && (
                    <form onSubmit={handlePinSubmit} className="mb-4">
                        <input
                            type="password"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={PIN_MAX_LENGTH}
                            value={pin}
                            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                            className="w-full px-4 py-3 mb-3 bg-gray-800 border border-gray-600 rounded-xl text-white text-center text-xl tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="••••"
                            aria-label="App PIN"
                        />
                        {error && (
                            <p role="alert" className="text-sm text-red-300 mb-3">{error}</p>
                        )}
                        <button
                            type="submit"
                            disabled={checking || pin.length < PIN_MIN_LENGTH}
                            className="w-full py-4 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded-xl font-bold text-lg"
                        >
                            Unlock with PIN
                        </button>
                    </form>
                )}

                {biometricAvailable && (
                    <button
                        onClick={handleBiometric}
                        className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-lg shadow-lg flex items-center justify-center gap-2"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5z"></path>
                            <path d="M16 16.24V19a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1v-2.76"></path>
                            <path d="M12 12v9"></path>
                            <path d="M10 12h4"></path>
                        </svg>
                        Unlock with Biometrics
                    </button>
                )}
            </motion.div>
        </div>
    );
};
