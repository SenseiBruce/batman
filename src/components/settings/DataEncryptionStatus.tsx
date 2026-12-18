import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Lock } from 'lucide-react';
import {
  countPlainFallbackKeys,
  describeEncryption,
  EncryptionStatus,
} from '../../utils/encryptionStatus';

const BADGE: Record<EncryptionStatus['state'], string> = {
  on: 'text-green-400 bg-green-400/10',
  partial: 'text-yellow-400 bg-yellow-400/10',
  off: 'text-gray-300 bg-gray-600/40',
  unknown: 'text-gray-300 bg-gray-600/40',
};

const ICON: Record<EncryptionStatus['state'], string> = {
  on: 'text-green-400',
  partial: 'text-yellow-400',
  off: 'text-gray-400',
  unknown: 'text-gray-400',
};

/** Settings row that shows how the app's data is actually stored. */
export const DataEncryptionStatus: React.FC = () => {
  const [status, setStatus] = useState<EncryptionStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const platform = Capacitor.getPlatform();
    const native = platform === 'android' || platform === 'ios';

    const load = async () => {
      let plain: number | null = 0;
      if (native) {
        try {
          const { keys } = await Preferences.keys();
          plain = countPlainFallbackKeys(keys);
        } catch {
          plain = null;
        }
      }
      if (!cancelled) setStatus(describeEncryption(platform, plain));
    };
    load();

    return () => {
      cancelled = true;
    };
  }, []);

  const state = status?.state ?? 'off';

  return (
    <div className="py-2 mb-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Lock className={`w-4 h-4 ${ICON[state]}`} />
          <span className="text-sm text-gray-300">Data Encryption</span>
        </div>
        {status ? (
          <span className={`text-xs px-2 py-1 rounded ${BADGE[state]}`} data-testid="encryption-badge">
            {status.label}
          </span>
        ) : (
          <span className="text-xs text-gray-500 px-2 py-1">Checking…</span>
        )}
      </div>
      {status && <p className="text-xs text-gray-400 mt-1">{status.detail}</p>}
    </div>
  );
};
