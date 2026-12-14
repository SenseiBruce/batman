import { LocalNotifications } from '@capacitor/local-notifications';
import type { Subscription } from '../services/subscriptionService';

/**
 * Renewal reminders for subscriptions, one per subscription.
 *
 * Each subscription gets a fixed notification id, so saving it again replaces
 * its reminder instead of adding a second one, and deleting it removes it.
 * The reminder fires at 9 AM local time the day before the due date.
 */
const KIND = 'subscription-renewal';
const ID_BASE = 100_000;
const ID_SPAN = 1_000_000_000;

type ReminderSub = Pick<Subscription, 'id' | 'merchant' | 'nextDueDate'>;

/** A stable notification id for a subscription (never the pending-review id 999). */
export function subscriptionReminderId(subId: string): number {
  let hash = 0;
  for (let i = 0; i < subId.length; i++) {
    hash = (hash * 31 + subId.charCodeAt(i)) | 0;
  }
  return ID_BASE + (Math.abs(hash) % ID_SPAN);
}

/** 9 AM local time on the day before a YYYY-MM-DD due date, or null if unreadable. */
export function reminderTimeFor(dueDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate);
  if (!match) return null;
  const at = new Date(+match[1], +match[2] - 1, +match[3] - 1, 9, 0, 0, 0);
  return Number.isNaN(at.getTime()) ? null : at;
}

async function canNotify(ask: boolean): Promise<boolean> {
  try {
    const status = ask
      ? await LocalNotifications.requestPermissions()
      : await LocalNotifications.checkPermissions();
    return status.display === 'granted';
  } catch {
    return false;
  }
}

function buildNotification(sub: ReminderSub, now: number) {
  const at = reminderTimeFor(sub.nextDueDate);
  if (!at || at.getTime() <= now) return null;
  return {
    id: subscriptionReminderId(sub.id),
    title: 'Subscription renewal',
    body: `${sub.merchant} renews tomorrow.`,
    schedule: { at },
    extra: { kind: KIND, subscriptionId: sub.id },
  };
}

/** Remove a subscription's reminder. */
export async function cancelSubscriptionReminder(subId: string): Promise<void> {
  try {
    await LocalNotifications.cancel({ notifications: [{ id: subscriptionReminderId(subId) }] });
  } catch {
    // Nothing scheduled, or notifications unavailable (web).
  }
}

/**
 * Set or replace one subscription's reminder. Asks for notification
 * permission, since the user just saved the subscription.
 */
export async function scheduleSubscriptionReminder(
  sub: ReminderSub,
  now: number = Date.now()
): Promise<boolean> {
  if (!(await canNotify(true))) return false;
  await cancelSubscriptionReminder(sub.id);
  const notification = buildNotification(sub, now);
  if (!notification) return false;
  await LocalNotifications.schedule({ notifications: [notification] });
  return true;
}

/**
 * Reminders scheduled by the app's earlier helper had a random id and no
 * kind, so they are recognised by their fixed title and wording instead.
 * They are always replaced by the current ones.
 */
function isLegacyReminder(n: {
  title?: string;
  body?: string;
  extra?: { kind?: string };
}): boolean {
  return (
    !n.extra?.kind &&
    n.title === 'Subscription Renewal' &&
    typeof n.body === 'string' &&
    n.body.endsWith('subscription is due tomorrow!')
  );
}

/**
 * Make the scheduled reminders match the list: one per subscription with a
 * future reminder time, none for deleted ones. Does not ask for permission.
 * Returns how many reminders are scheduled.
 */
export async function syncSubscriptionReminders(
  subs: ReminderSub[],
  now: number = Date.now()
): Promise<number> {
  if (!(await canNotify(false))) return 0;

  const wanted = subs
    .map((sub) => buildNotification(sub, now))
    .filter((n): n is NonNullable<typeof n> => n !== null);
  const wantedIds = new Set(wanted.map((n) => n.id));

  try {
    const { notifications } = await LocalNotifications.getPending();
    const stale = notifications.filter(
      (n) => (n.extra?.kind === KIND || isLegacyReminder(n)) && !wantedIds.has(n.id)
    );
    // Replace the wanted ones too, so a changed date or name is picked up.
    const toCancel = [...stale.map((n) => ({ id: n.id })), ...wanted.map((n) => ({ id: n.id }))];
    if (toCancel.length > 0) await LocalNotifications.cancel({ notifications: toCancel });
  } catch {
    // getPending is unavailable on web; scheduling below still replaces by id.
  }

  if (wanted.length > 0) await LocalNotifications.schedule({ notifications: wanted });
  return wanted.length;
}
