import { describe, expect, it } from 'vitest';
import type { Goal } from '../types';
import { describeGoalPlan, formatGoalDay, goalStartDay, parseGoalDeadline, planGoal } from './goalPlan';

const fmt = (n: number) => `₹${n}`;
// Today: 16 December 2026, midday local time.
const now = new Date(2026, 11, 16, 12);

const goal = (extra: Partial<Goal> = {}): Goal => ({
  id: 'goal-x',
  name: 'Laptop',
  targetAmount: 60000,
  savedAmount: 0,
  icon: '🎯',
  color: 'bg-blue-500',
  isCompleted: false,
  ...extra,
});

describe('parseGoalDeadline', () => {
  it('takes today or a later real day', () => {
    expect(parseGoalDeadline('2026-12-16', now)).toBe('2026-12-16');
    expect(parseGoalDeadline(' 2027-06-30 ', now)).toBe('2027-06-30');
  });

  it('refuses past, impossible and unreadable dates', () => {
    expect(parseGoalDeadline('2026-12-15', now)).toBeNull();
    expect(parseGoalDeadline('2027-02-30', now)).toBeNull();
    expect(parseGoalDeadline('next year', now)).toBeNull();
    expect(parseGoalDeadline('', now)).toBeNull();
  });
});

describe('goalStartDay', () => {
  it('uses createdAt first, then the time in a goal-<ms> id', () => {
    expect(goalStartDay({ id: 'goal-1', createdAt: '2026-11-01' })).toBe('2026-11-01');
    const ms = new Date(2026, 9, 5, 10).getTime();
    expect(goalStartDay({ id: `goal-${ms}` })).toBe('2026-10-05');
  });

  it('does not trust a short or odd id', () => {
    expect(goalStartDay({ id: 'goal-1' })).toBeNull();
    expect(goalStartDay({ id: 'abc' })).toBeNull();
  });
});

describe('planGoal', () => {
  it('has nothing to plan for a finished goal or one without a target', () => {
    expect(planGoal(goal({ isCompleted: true }), now)).toEqual({ kind: 'done' });
    expect(planGoal(goal({ savedAmount: 60000 }), now)).toEqual({ kind: 'done' });
    expect(planGoal(goal({ targetAmount: 0 }), now)).toEqual({ kind: 'done' });
    expect(describeGoalPlan({ kind: 'done' }, fmt)).toEqual([]);
  });

  it('asks for a target date when there is no date and no pace yet', () => {
    const plan = planGoal(goal(), now);
    expect(plan).toEqual({ kind: 'none', remaining: 60000 });
    expect(describeGoalPlan(plan, fmt)).toEqual(['Set a target date to see how much to save each month.']);
  });

  it('says what to save a month for a far target date', () => {
    // 196 days to 30 June 2027, 50,000 left.
    const plan = planGoal(goal({ savedAmount: 10000, deadline: '2027-06-30' }), now);
    expect(plan).toMatchObject({ kind: 'byDate', daysLeft: 196, remaining: 50000, onTrack: null });
    if (plan.kind !== 'byDate') throw new Error('expected a date plan');
    expect(plan.perMonth).toBe(Math.ceil(50000 / (196 / (365.25 / 12))));
    expect(describeGoalPlan(plan, fmt)).toEqual([
      `Save ₹${plan.perMonth} a month to reach it by 30 Jun 2027.`,
    ]);
  });

  it('switches to a week, then a day, as the date comes closer', () => {
    const weeks = planGoal(goal({ savedAmount: 46000, deadline: '2027-01-13' }), now); // 28 days
    expect(describeGoalPlan(weeks, fmt)).toEqual(['Save ₹3500 a week to reach it by 13 Jan 2027.']);
    const days = planGoal(goal({ savedAmount: 59000, deadline: '2026-12-26' }), now); // 10 days
    expect(describeGoalPlan(days, fmt)).toEqual(['Save ₹100 a day to reach it by 26 Dec 2026.']);
  });

  it('says on track or behind from the pace since the goal was made', () => {
    // Made 100 days ago, 20,000 saved: 200 a day, 40,000 left takes 200 days (4 Jul 2027).
    const base = { createdAt: '2026-09-07', savedAmount: 20000 };
    const late = planGoal(goal({ ...base, deadline: '2027-03-31' }), now);
    expect(late).toMatchObject({ kind: 'byDate', paceDay: '2027-07-04', onTrack: false });
    expect(describeGoalPlan(late, fmt)[1]).toBe("Behind: at your pace so far you'd get there around Jul 2027.");

    const fine = planGoal(goal({ ...base, deadline: '2027-08-31' }), now);
    expect(fine).toMatchObject({ onTrack: true });
    expect(describeGoalPlan(fine, fmt)[1]).toBe("On track: at your pace so far you'd get there around Jul 2027.");
  });

  it('gives a pace date without a target date, after the first week', () => {
    const plan = planGoal(goal({ createdAt: '2026-09-07', savedAmount: 20000 }), now);
    expect(plan).toEqual({ kind: 'pace', remaining: 40000, paceDay: '2027-07-04', tooSlow: false });
    expect(describeGoalPlan(plan, fmt)).toEqual(["At your pace so far you'd get there around Jul 2027."]);
    // Made three days ago: too early to tell.
    expect(planGoal(goal({ createdAt: '2026-12-13', savedAmount: 20000 }), now).kind).toBe('none');
  });

  it('says over 10 years for a very slow pace', () => {
    const plan = planGoal(goal({ createdAt: '2026-09-07', savedAmount: 10, targetAmount: 1000000 }), now);
    expect(plan).toMatchObject({ kind: 'pace', tooSlow: true, paceDay: null });
    expect(describeGoalPlan(plan, fmt)[0]).toMatch(/over 10 years/);
  });

  it('handles today and a passed target date', () => {
    const today = planGoal(goal({ savedAmount: 50000, deadline: '2026-12-16' }), now);
    expect(describeGoalPlan(today, fmt)).toEqual(['Target date is today, ₹10000 still to go.']);
    const passed = planGoal(goal({ savedAmount: 50000, deadline: '2026-12-01' }), now);
    expect(describeGoalPlan(passed, fmt)).toEqual(['The target date (1 Dec 2026) has passed, ₹10000 still to go.']);
  });
});

describe('formatGoalDay', () => {
  it('writes the day the same in every time zone', () => {
    expect(formatGoalDay('2027-01-01')).toBe('1 Jan 2027');
  });
});
