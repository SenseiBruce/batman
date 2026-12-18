import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const { platform, keys } = vi.hoisted(() => ({
  platform: { value: 'web' },
  keys: { value: [] as string[], fail: false },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => platform.value },
}));

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    keys: vi.fn(async () => {
      if (keys.fail) throw new Error('unavailable');
      return { keys: keys.value };
    }),
  },
}));

import { Preferences } from '@capacitor/preferences';
import { DataEncryptionStatus } from './DataEncryptionStatus';

describe('DataEncryptionStatus', () => {
  beforeEach(() => {
    platform.value = 'web';
    keys.value = [];
    keys.fail = false;
    vi.mocked(Preferences.keys).mockClear();
  });

  it('shows Off in the browser without reading storage', async () => {
    render(<DataEncryptionStatus />);
    expect(await screen.findByText('Off')).toBeInTheDocument();
    expect(screen.getByText(/without encryption/)).toBeInTheDocument();
    expect(Preferences.keys).not.toHaveBeenCalled();
  });

  it('shows On for an Android phone with nothing in plain storage', async () => {
    platform.value = 'android';
    keys.value = ['splitExpenses', 'friends'];
    render(<DataEncryptionStatus />);
    expect(await screen.findByText('On')).toBeInTheDocument();
    expect(screen.getByText(/Android Keystore/)).toBeInTheDocument();
  });

  it('shows Partial when some secure data fell back to plain storage', async () => {
    platform.value = 'android';
    keys.value = ['secure_transactions', 'secure_categories', 'friends'];
    render(<DataEncryptionStatus />);
    expect(await screen.findByText('Partial')).toBeInTheDocument();
    expect(screen.getByText(/2 items could not be saved/)).toBeInTheDocument();
  });

  it('never claims Active', async () => {
    platform.value = 'ios';
    render(<DataEncryptionStatus />);
    await screen.findByText('On');
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });

  it('says Unknown when the key list cannot be read', async () => {
    platform.value = 'android';
    keys.fail = true;
    render(<DataEncryptionStatus />);
    expect(await screen.findByText('Unknown')).toBeInTheDocument();
  });
});
