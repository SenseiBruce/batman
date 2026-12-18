import type { WishlistItem } from '../types';

const HOUR_MS = 60 * 60 * 1000;

/** A wishlist price: a number above zero, commas allowed (1,45,000). Null if unreadable. */
export function parseWishlistPrice(text: string): number | null {
  const cleaned = text.replace(/,/g, '').trim();
  if (!/^\d*\.?\d+$/.test(cleaned)) return null;
  const value = Math.round(Number(cleaned) * 100) / 100;
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Milliseconds left before a locked item unlocks; 0 once unlocked or unreadable. */
export function cooldownRemaining(item: WishlistItem, now: number): number {
  if (item.status !== 'locked') return 0;
  const added = new Date(item.dateAdded).getTime();
  const hours = Number(item.cooldownHours);
  if (!Number.isFinite(added) || !Number.isFinite(hours) || hours <= 0) return 0;
  return Math.max(0, added + hours * HOUR_MS - now);
}

/** How much of the cooldown has passed, 0 to 100. */
export function cooldownProgress(item: WishlistItem, now: number): number {
  const total = Number(item.cooldownHours) * HOUR_MS;
  if (!(total > 0)) return 100;
  return Math.min(100, Math.max(0, (1 - cooldownRemaining(item, now) / total) * 100));
}

/** "2d 5h", "5h 12m" or "12m"; under a minute reads "under a minute". */
export function formatCooldown(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) return 'under a minute';
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}
