import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BackupRestorePanel } from './BackupRestorePanel';

vi.mock('../../services/cloudAuthService', () => ({
  CloudAuthService: {
    getCurrentUser: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  },
}));

vi.mock('../../services/syncService', () => ({
  SyncService: {
    backupToCloud: vi.fn(),
    restoreFromCloud: vi.fn(),
  },
}));

vi.mock('react-hot-toast', () => ({
  default: {
    loading: vi.fn(() => 'toast-1'),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../utils/localBackupExport', () => ({
  collectLocalBackup: vi.fn(async () => ({ exportedAt: '2026-08-24T00:00:00.000Z', data: {} })),
  backupFilename: () => 'jarvis-backup-2026-08-24.json',
  downloadJson: vi.fn(),
}));

vi.mock('../../utils/localBackupImport', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/localBackupImport')>();
  return { ...actual, applyLocalBackup: vi.fn(async () => ['transactions']) };
});

import { CloudAuthService } from '../../services/cloudAuthService';
import { SyncService } from '../../services/syncService';
import toast from 'react-hot-toast';
import { collectLocalBackup, downloadJson } from '../../utils/localBackupExport';
import { applyLocalBackup } from '../../utils/localBackupImport';

const backupFile = (body: string) =>
  new File([body], 'jarvis-backup-2026-08-24.json', { type: 'application/json' });

const validBackup = JSON.stringify({
  exportedAt: '2026-08-24T00:00:00.000Z',
  data: {
    transactions: [
      { id: 't1', amount: 120, type: 'debit', date: '2026-08-20T10:00:00.000Z', merchant: 'Cafe' },
    ],
  },
});

const signedInUser = {
  uid: 'u1',
  email: 'ada@example.com',
  displayName: 'Ada Lovelace',
  photoURL: '',
};

describe('BackupRestorePanel', () => {
  beforeEach(() => {
    vi.mocked(CloudAuthService.getCurrentUser).mockResolvedValue(signedInUser);
    vi.mocked(SyncService.backupToCloud).mockReset().mockResolvedValue(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('backs up after confirm and shows a success toast', async () => {
    render(<BackupRestorePanel />);
    fireEvent.click(await screen.findByRole('button', { name: /^Backup$/i }));
    await waitFor(() => expect(SyncService.backupToCloud).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalled();
  });

  it('does not backup when the user cancels', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<BackupRestorePanel />);
    fireEvent.click(await screen.findByRole('button', { name: /^Backup$/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Backup$/i })).toBeTruthy());
    expect(SyncService.backupToCloud).not.toHaveBeenCalled();
  });

  it('downloads a local JSON backup without requiring cloud sign-in', async () => {
    vi.mocked(CloudAuthService.getCurrentUser).mockResolvedValue(null);
    render(<BackupRestorePanel />);
    fireEvent.click(await screen.findByRole('button', { name: /download local backup/i }));
    await waitFor(() => expect(collectLocalBackup).toHaveBeenCalled());
    expect(downloadJson).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalled();
  });

  it('restores a local backup file after confirm, without cloud sign-in', async () => {
    vi.mocked(CloudAuthService.getCurrentUser).mockResolvedValue(null);
    vi.mocked(applyLocalBackup).mockClear();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<BackupRestorePanel />);
    fireEvent.change(screen.getByTestId('local-backup-file'), {
      target: { files: [backupFile(validBackup)] },
    });
    await waitFor(() => expect(applyLocalBackup).toHaveBeenCalled());
    expect(confirmSpy.mock.calls.at(-1)?.[0]).toContain('1 transaction from 2026-08-24');
    expect(toast.success).toHaveBeenCalledWith('Backup restored. Reloading...');
  });

  it('does not restore when the user cancels', async () => {
    vi.mocked(applyLocalBackup).mockClear();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<BackupRestorePanel />);
    fireEvent.change(screen.getByTestId('local-backup-file'), {
      target: { files: [backupFile(validBackup)] },
    });
    await waitFor(() => expect(window.confirm).toHaveBeenCalled());
    expect(applyLocalBackup).not.toHaveBeenCalled();
  });

  it('shows why a file is refused and writes nothing', async () => {
    vi.mocked(applyLocalBackup).mockClear();
    render(<BackupRestorePanel />);
    fireEvent.change(screen.getByTestId('local-backup-file'), {
      target: { files: [backupFile('not json')] },
    });
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This file is not valid JSON.'));
    expect(applyLocalBackup).not.toHaveBeenCalled();
  });
});
