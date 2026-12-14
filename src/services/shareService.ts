import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

const isCancel = (error: unknown) =>
  /cancel|abort/i.test(error instanceof Error ? `${error.name} ${error.message}` : String(error));

async function copy(text: string): Promise<ShareOutcome> {
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * Open the phone's share sheet with some text, so the user picks the app and
 * the person. Nothing is sent by this call itself. Where no share sheet
 * exists, the text is copied instead.
 */
export async function shareText(text: string, title: string): Promise<ShareOutcome> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({ title, text, dialogTitle: title });
      return 'shared';
    } catch (error) {
      if (isCancel(error)) return 'cancelled';
      return copy(text);
    }
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      if (isCancel(error)) return 'cancelled';
    }
  }
  return copy(text);
}
