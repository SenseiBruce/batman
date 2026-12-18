import type { Goal } from '../types';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Read a typed amount: a plain number, with commas allowed (1,45,000). Null if unreadable. */
function readAmount(text: string | null | undefined): number | null {
  if (text == null) return null;
  const cleaned = text.replace(/,/g, '').trim();
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null;
  const value = round2(Number(cleaned));
  return Number.isFinite(value) ? value : null;
}

/** A goal target must be a readable amount above zero. */
export function parseGoalTarget(text: string): number | null {
  const value = readAmount(text);
  return value !== null && value > 0 ? value : null;
}

export interface SavingsResult {
  goal: Goal;
  /** True only on the change that first reaches the target. */
  justCompleted: boolean;
}

/**
 * Add (or, with a minus sign, take out) savings on a goal. Savings never go below zero,
 * and a goal stops counting as completed if money taken out drops it under its target.
 * Returns null for an empty, unreadable or zero amount, so nothing changes.
 */
export function applySavings(goal: Goal, text: string | null | undefined): SavingsResult | null {
  const value = readAmount(text);
  if (value === null || value === 0) return null;
  const savedAmount = Math.max(0, round2(goal.savedAmount + value));
  const isCompleted = goal.targetAmount > 0 && savedAmount >= goal.targetAmount;
  return {
    goal: { ...goal, savedAmount, isCompleted },
    justCompleted: isCompleted && !goal.isCompleted,
  };
}

/** Progress toward the target as 0 to 100, and 0 for a goal with no usable target. */
export function goalProgress(goal: Pick<Goal, 'savedAmount' | 'targetAmount'>): number {
  if (!(goal.targetAmount > 0) || !Number.isFinite(goal.savedAmount)) return 0;
  return Math.min(100, Math.max(0, (goal.savedAmount / goal.targetAmount) * 100));
}
