import { describe, expect, it } from 'vitest';
import type { Goal } from '../types';
import { applySavings, goalProgress, parseGoalTarget } from './goalSavings';

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'goal-1',
  name: 'New Phone',
  targetAmount: 20000,
  savedAmount: 5000,
  icon: '🎯',
  color: 'bg-blue-500',
  isCompleted: false,
  ...over,
});

describe('parseGoalTarget', () => {
  it('reads plain and comma-grouped amounts', () => {
    expect(parseGoalTarget('20000')).toBe(20000);
    expect(parseGoalTarget(' 1,45,000 ')).toBe(145000);
    expect(parseGoalTarget('999.999')).toBe(1000);
  });

  it('rejects empty, zero, negative and unreadable targets', () => {
    expect(parseGoalTarget('')).toBeNull();
    expect(parseGoalTarget('0')).toBeNull();
    expect(parseGoalTarget('-500')).toBeNull();
    expect(parseGoalTarget('abc')).toBeNull();
    expect(parseGoalTarget('12abc')).toBeNull();
  });
});

describe('applySavings', () => {
  it('adds savings', () => {
    expect(applySavings(goal(), '2,500')).toEqual({
      goal: goal({ savedAmount: 7500 }),
      justCompleted: false,
    });
  });

  it('marks the goal completed once, when it reaches the target', () => {
    const first = applySavings(goal(), '15000');
    expect(first).toEqual({
      goal: goal({ savedAmount: 20000, isCompleted: true }),
      justCompleted: true,
    });
    expect(applySavings(first!.goal, '100')?.justCompleted).toBe(false);
  });

  it('takes money out with a minus sign, never below zero', () => {
    expect(applySavings(goal(), '-2000')?.goal.savedAmount).toBe(3000);
    expect(applySavings(goal(), '-9000')?.goal.savedAmount).toBe(0);
  });

  it('reopens a completed goal when money taken out drops it under the target', () => {
    const done = goal({ savedAmount: 20000, isCompleted: true });
    expect(applySavings(done, '-1')?.goal).toMatchObject({
      savedAmount: 19999,
      isCompleted: false,
    });
  });

  it('changes nothing for a cancelled prompt, zero or text', () => {
    expect(applySavings(goal(), null)).toBeNull();
    expect(applySavings(goal(), '')).toBeNull();
    expect(applySavings(goal(), '0')).toBeNull();
    expect(applySavings(goal(), 'lots')).toBeNull();
  });

  it('keeps paise without floating point leftovers', () => {
    expect(applySavings(goal({ savedAmount: 0.1 }), '0.2')?.goal.savedAmount).toBe(0.3);
  });
});

describe('goalProgress', () => {
  it('is the share of the target saved, capped at 100', () => {
    expect(goalProgress(goal())).toBe(25);
    expect(goalProgress(goal({ savedAmount: 30000 }))).toBe(100);
  });

  it('is 0 for a goal with no usable target instead of NaN or Infinity', () => {
    expect(goalProgress(goal({ targetAmount: 0 }))).toBe(0);
    expect(goalProgress(goal({ targetAmount: NaN }))).toBe(0);
    expect(goalProgress(goal({ savedAmount: NaN }))).toBe(0);
  });
});
