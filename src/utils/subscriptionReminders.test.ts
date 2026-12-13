import { beforeEach, describe, expect, it, vi } from 'vitest';

type Pending = { id: number; title?: string; body?: string; extra?: { kind?: string } };

const { ln, pending } = vi.hoisted(() => {
  const pending: Pending[] = [];
  return {
    pending,
    ln: {
      requestPermissions: vi.fn(async () => ({ display: 'granted' })),
      checkPermissions: vi.fn(async () => ({ display: 'granted' })),
      getPending: vi.fn(async () => ({ notifications: [...pending] })),
      cancel: vi.fn(async ({ notifications }: { notifications: { id: number }[] }) => {
        const ids = new Set(notifications.map((n) => n.id));
        for (let i = pending.length - 1; i >= 0; i--)
          if (ids.has(pending[i].id)) pending.splice(i, 1);
      }),
      schedule: vi.fn(async ({ notifications }: { notifications: Pending[] }) => {
        pending.push(...notifications);
      }),
    },
  };
});

vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: ln }));

import {
  cancelSubscriptionReminder,
  reminderTimeFor,
  scheduleSubscriptionReminder,
  subscriptionReminderId,
  syncSubscriptionReminders,
} from './subscriptionReminders';

// A fixed "now" well before the made-up due dates below.
const NOW = new Date(2026, 7, 1, 12, 0, 0).getTime();
const netflix = { id: 'sub-netflix-monthly', merchant: 'Netflix', nextDueDate: '2026-08-10' };
const gym = { id: 'sub-gym-monthly', merchant: 'Gym', nextDueDate: '2026-08-20' };

describe('subscription reminders', () => {
  beforeEach(() => {
    pending.length = 0;
    Object.values(ln).forEach((fn) => fn.mockClear());
    ln.checkPermissions.mockResolvedValue({ display: 'granted' });
  });

  it('gives each subscription its own stable id, never 999', () => {
    expect(subscriptionReminderId('a')).toBe(subscriptionReminderId('a'));
    expect(subscriptionReminderId('a')).not.toBe(subscriptionReminderId('b'));
    expect(subscriptionReminderId('a')).toBeGreaterThan(999);
  });

  it('reminds at 9 AM local time the day before, including across a month', () => {
    const at = reminderTimeFor('2026-09-01')!;
    expect([at.getFullYear(), at.getMonth() + 1, at.getDate(), at.getHours()]).toEqual([
      2026, 8, 31, 9,
    ]);
    expect(reminderTimeFor('2026-09-01T00:00:00.000Z')!.getDate()).toBe(31);
    expect(reminderTimeFor('soon')).toBeNull();
  });

  it('replaces the reminder when a subscription is saved again', async () => {
    await scheduleSubscriptionReminder(netflix, NOW);
    await scheduleSubscriptionReminder({ ...netflix, nextDueDate: '2026-08-12' }, NOW);
    expect(pending).toHaveLength(1);
    const at = (pending[0] as unknown as { schedule: { at: Date } }).schedule.at;
    expect(at.getDate()).toBe(11);
  });

  it('does not schedule a reminder whose time has passed', async () => {
    const scheduled = await scheduleSubscriptionReminder(
      { ...netflix, nextDueDate: '2026-08-01' },
      NOW
    );
    expect(scheduled).toBe(false);
    expect(pending).toHaveLength(0);
  });

  it('removes the reminder of a deleted subscription', async () => {
    await scheduleSubscriptionReminder(netflix, NOW);
    await cancelSubscriptionReminder(netflix.id);
    expect(pending).toHaveLength(0);
  });

  it('syncs to the list: adds missing ones, drops deleted ones, leaves other notifications', async () => {
    pending.push({ id: 999, extra: { kind: 'pending-review' } });
    await scheduleSubscriptionReminder(netflix, NOW);

    await expect(syncSubscriptionReminders([gym], NOW)).resolves.toBe(1);
    expect(pending.map((n) => n.id).sort()).toEqual([999, subscriptionReminderId(gym.id)].sort());

    await syncSubscriptionReminders([gym], NOW);
    expect(pending).toHaveLength(2);
  });

  it('replaces reminders left by the earlier helper, and only those', async () => {
    pending.push(
      {
        id: 123456789,
        title: 'Subscription Renewal',
        body: 'Your Netflix subscription is due tomorrow!',
      },
      { id: 42, title: 'Something else', body: 'Not a reminder' }
    );
    await syncSubscriptionReminders([netflix], NOW);
    expect(pending.map((n) => n.id).sort()).toEqual(
      [42, subscriptionReminderId(netflix.id)].sort()
    );
  });

  it('does not ask for permission when syncing', async () => {
    ln.checkPermissions.mockResolvedValue({ display: 'prompt' });
    await expect(syncSubscriptionReminders([netflix], NOW)).resolves.toBe(0);
    expect(ln.requestPermissions).not.toHaveBeenCalled();
    expect(ln.schedule).not.toHaveBeenCalled();
  });
});
