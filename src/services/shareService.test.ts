import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { isNative, nativeShare } = vi.hoisted(() => ({
  isNative: vi.fn(() => false),
  nativeShare: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: isNative } }));
vi.mock('@capacitor/share', () => ({ Share: { share: nativeShare } }));

import { shareText } from './shareService';

const writeText = vi.fn();

describe('shareText', () => {
  beforeEach(() => {
    isNative.mockReturnValue(false);
    nativeShare.mockReset();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  });

  it('uses the phone share sheet in the app', async () => {
    isNative.mockReturnValue(true);
    nativeShare.mockResolvedValue({});
    await expect(shareText('hello', 'Title')).resolves.toBe('shared');
    expect(nativeShare).toHaveBeenCalledWith({
      title: 'Title',
      text: 'hello',
      dialogTitle: 'Title',
    });
  });

  it('reports a cancelled share sheet without copying', async () => {
    isNative.mockReturnValue(true);
    nativeShare.mockRejectedValue(new Error('Share canceled'));
    await expect(shareText('hello', 'Title')).resolves.toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('uses the browser share sheet where there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    await expect(shareText('hello', 'Title')).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'Title', text: 'hello' });
  });

  it('copies the text when nothing can share it', async () => {
    await expect(shareText('hello', 'Title')).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('says it failed when copying fails too', async () => {
    writeText.mockRejectedValue(new Error('denied'));
    await expect(shareText('hello', 'Title')).resolves.toBe('failed');
  });
});
