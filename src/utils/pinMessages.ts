import { PinCheck } from '../services/pinService';

/** Words to show for a failed PIN check. */
export function pinErrorMessage(check: PinCheck, now: number = Date.now()): string {
  if (check.ok) return '';
  if (check.reason === 'locked') {
    const seconds = Math.max(1, Math.ceil((check.retryAt - now) / 1000));
    return `Too many wrong tries. Try again in ${seconds} seconds.`;
  }
  if (check.reason === 'wrong') {
    return check.attemptsLeft === 1
      ? 'Wrong PIN. 1 try left before a short pause.'
      : `Wrong PIN. ${check.attemptsLeft} tries left before a short pause.`;
  }
  return 'No PIN is set.';
}
