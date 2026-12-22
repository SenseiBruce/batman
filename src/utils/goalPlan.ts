import type { Goal } from '../types';
import { localDay } from './localDate';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 365.25 / 12;
/** Ids made by the Goals card are goal-<milliseconds>; older ones before this are not trusted as a start date. */
const EARLIEST_START = Date.UTC(2020, 0, 1);
/** Pace projections further out than this are shown as "over 10 years". */
const MAX_PROJECTION_DAYS = 3653;

type PlanGoal = Pick<Goal, 'id' | 'savedAmount' | 'targetAmount' | 'isCompleted' | 'deadline' | 'createdAt'>;

/** Whole days from one YYYY-MM-DD to another, with no time zone or daylight saving involved. */
function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}

function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return next.toISOString().slice(0, 10);
}

/** When the goal was started: its createdAt, or the time in a goal-<ms> id. Null if unknown. */
export function goalStartDay(goal: Pick<Goal, 'id' | 'createdAt'>): string | null {
  if (goal.createdAt) {
    const day = localDay(goal.createdAt);
    if (day) return day;
  }
  const match = /^goal-(\d{12,})$/.exec(goal.id);
  if (match) {
    const ms = Number(match[1]);
    if (ms >= EARLIEST_START && ms <= Date.now() + DAY_MS) return localDay(ms);
  }
  return null;
}

/**
 * A target date typed in the date box: YYYY-MM-DD, a real calendar day, today or later.
 * Returns the day, or null when it cannot be used.
 */
export function parseGoalDeadline(text: string, now: Date = new Date()): string | null {
  const value = text.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return daysBetween(localDay(now), value) >= 0 ? value : null;
}

export type GoalPlan =
  | { kind: 'done' }
  | { kind: 'overdue'; remaining: number; deadline: string }
  | { kind: 'dueToday'; remaining: number; deadline: string }
  | {
      kind: 'byDate';
      remaining: number;
      deadline: string;
      daysLeft: number;
      perDay: number;
      perWeek: number;
      perMonth: number;
      /** Where the pace so far would get to the target, when there is a pace. */
      paceDay: string | null;
      /** True when the pace so far reaches the target by the date. Null with no pace. */
      onTrack: boolean | null;
    }
  | { kind: 'pace'; remaining: number; paceDay: string | null; tooSlow: boolean }
  | { kind: 'none'; remaining: number };

/** The day the pace so far reaches the target, and whether that is beyond 10 years. */
function paceProjection(goal: PlanGoal, today: string, remaining: number): { day: string | null; tooSlow: boolean } {
  const start = goalStartDay(goal);
  if (!start || !(goal.savedAmount > 0)) return { day: null, tooSlow: false };
  const daysSoFar = daysBetween(start, today);
  if (daysSoFar < 7) return { day: null, tooSlow: false };
  const perDay = goal.savedAmount / daysSoFar;
  const daysToGo = Math.ceil(remaining / perDay);
  if (daysToGo > MAX_PROJECTION_DAYS) return { day: null, tooSlow: true };
  return { day: addDays(today, daysToGo), tooSlow: false };
}

/**
 * What it takes to reach a goal. With a target date: how much to save a day, week and
 * month to get there, and whether the pace so far is on track. Without one: when the
 * pace so far (savings since the goal was made, after its first week) gets there.
 */
export function planGoal(goal: PlanGoal, now: Date = new Date()): GoalPlan {
  const remaining = Math.max(0, Math.round((goal.targetAmount - goal.savedAmount) * 100) / 100);
  if (goal.isCompleted || !(goal.targetAmount > 0) || remaining <= 0) return { kind: 'done' };

  const today = localDay(now);
  const deadline = goal.deadline ? localDay(goal.deadline) : '';
  const pace = paceProjection(goal, today, remaining);

  if (deadline) {
    const daysLeft = daysBetween(today, deadline);
    if (daysLeft < 0) return { kind: 'overdue', remaining, deadline };
    if (daysLeft === 0) return { kind: 'dueToday', remaining, deadline };
    const paceDay = pace.day;
    const onTrack = paceDay ? daysBetween(paceDay, deadline) >= 0 : pace.tooSlow ? false : null;
    return {
      kind: 'byDate',
      remaining,
      deadline,
      daysLeft,
      perDay: Math.ceil(remaining / daysLeft),
      perWeek: Math.ceil(remaining / Math.max(1, daysLeft / 7)),
      perMonth: Math.ceil(remaining / Math.max(1, daysLeft / DAYS_PER_MONTH)),
      paceDay,
      onTrack,
    };
  }

  if (pace.day || pace.tooSlow) return { kind: 'pace', remaining, paceDay: pace.day, tooSlow: pace.tooSlow };
  return { kind: 'none', remaining };
}

const asDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

/** 5 Feb 2027 */
export function formatGoalDay(day: string): string {
  return asDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Feb 2027 */
function formatGoalMonth(day: string): string {
  return asDate(day).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** One or two short lines for the goal card. Empty for a finished goal. */
export function describeGoalPlan(plan: GoalPlan, format: (amount: number) => string): string[] {
  switch (plan.kind) {
    case 'done':
      return [];
    case 'overdue':
      return [`The target date (${formatGoalDay(plan.deadline)}) has passed, ${format(plan.remaining)} still to go.`];
    case 'dueToday':
      return [`Target date is today, ${format(plan.remaining)} still to go.`];
    case 'byDate': {
      const by = formatGoalDay(plan.deadline);
      const need =
        plan.daysLeft <= 14
          ? `Save ${format(plan.perDay)} a day to reach it by ${by}.`
          : plan.daysLeft <= 62
            ? `Save ${format(plan.perWeek)} a week to reach it by ${by}.`
            : `Save ${format(plan.perMonth)} a month to reach it by ${by}.`;
      if (plan.onTrack === true) return [need, `On track: at your pace so far you'd get there around ${formatGoalMonth(plan.paceDay!)}.`];
      if (plan.onTrack === false)
        return [
          need,
          plan.paceDay
            ? `Behind: at your pace so far you'd get there around ${formatGoalMonth(plan.paceDay)}.`
            : "Behind: at your pace so far it would take over 10 years.",
        ];
      return [need];
    }
    case 'pace':
      return [
        plan.tooSlow
          ? 'At your pace so far it would take over 10 years. Set a target date to see what to save each month.'
          : `At your pace so far you'd get there around ${formatGoalMonth(plan.paceDay!)}.`,
      ];
    default:
      return ['Set a target date to see how much to save each month.'];
  }
}
