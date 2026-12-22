import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Goal } from '../types';
import { GoalsWidget } from './GoalsWidget';

vi.mock('../contexts/CurrencyContext', () => ({
  useCurrency: () => ({ currencySymbol: '₹', formatAmount: (n: number) => `₹${n}` }),
}));

vi.mock('../services/hapticService', () => ({
  HapticService: { light: vi.fn(), medium: vi.fn(), success: vi.fn() },
}));

vi.mock('./AnimatedNumber', () => ({
  AnimatedNumber: ({ value, prefix = '', suffix = '' }: any) => (
    <span>{`${prefix}${Math.round(value)}${suffix}`}</span>
  ),
  AnimatedProgressBar: () => <div />,
}));

const trip: Goal = {
  id: 'goal-trip',
  name: 'Goa Trip',
  targetAmount: 30000,
  savedAmount: 2000,
  icon: '🎯',
  color: 'bg-blue-500',
  isCompleted: false,
};

const setup = (goals: Goal[]) => {
  const props = { goals, onAddGoal: vi.fn(), onUpdateGoal: vi.fn(), onDeleteGoal: vi.fn() };
  render(<GoalsWidget {...props} />);
  return props;
};

describe('GoalsWidget target dates', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('creates a goal with a target date and a start time', () => {
    const props = setup([]);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Goal' }));
    fireEvent.change(screen.getByPlaceholderText('Goal Name (e.g. New Phone)'), { target: { value: 'Bike' } });
    fireEvent.change(screen.getByPlaceholderText('Target Amount (₹)'), { target: { value: '90000' } });
    fireEvent.change(screen.getByLabelText('Target date (optional)'), { target: { value: '2027-12-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));
    expect(props.onAddGoal).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Bike', deadline: '2027-12-31', createdAt: expect.any(String) }),
    );
  });

  it('refuses a target date in the past', () => {
    const props = setup([]);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Goal' }));
    fireEvent.change(screen.getByPlaceholderText('Goal Name (e.g. New Phone)'), { target: { value: 'Bike' } });
    fireEvent.change(screen.getByPlaceholderText('Target Amount (₹)'), { target: { value: '90000' } });
    fireEvent.change(screen.getByLabelText('Target date (optional)'), { target: { value: '2026-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));
    expect(screen.getByRole('alert').textContent).toBe('Pick a target date from today on, or leave it empty.');
    expect(props.onAddGoal).not.toHaveBeenCalled();
  });

  it('shows what to save for a goal with a date', () => {
    // 28,000 left over 28 days: 7,000 a week.
    setup([{ ...trip, deadline: '2027-01-13' }]);
    expect(screen.getByText('Save ₹7000 a week to reach it by 13 Jan 2027.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change target date for Goa Trip' })).toBeTruthy();
  });

  it('sets a date on a goal without opening the savings prompt', () => {
    const prompt = vi.spyOn(window, 'prompt');
    const props = setup([trip]);
    expect(screen.getByText('Set a target date to see how much to save each month.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Set target date for Goa Trip' }));
    fireEvent.change(screen.getByLabelText('Target date for Goa Trip'), { target: { value: '2027-03-31' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save date' }));
    expect(props.onUpdateGoal).toHaveBeenCalledWith({ ...trip, deadline: '2027-03-31' });
    expect(prompt).not.toHaveBeenCalled();
  });

  it('removes a date', () => {
    const props = setup([{ ...trip, deadline: '2027-03-31' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Change target date for Goa Trip' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove date' }));
    expect(props.onUpdateGoal).toHaveBeenCalledWith(trip);
  });

  it('refuses a past date on an existing goal', () => {
    const props = setup([trip]);
    fireEvent.click(screen.getByRole('button', { name: 'Set target date for Goa Trip' }));
    fireEvent.change(screen.getByLabelText('Target date for Goa Trip'), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save date' }));
    expect(screen.getByRole('alert').textContent).toBe('Pick a date from today on.');
    expect(props.onUpdateGoal).not.toHaveBeenCalled();
  });

  it('shows no plan on a completed goal', () => {
    setup([{ ...trip, savedAmount: 30000, isCompleted: true, deadline: '2027-01-13' }]);
    expect(screen.queryByText(/a week to reach it/)).toBeNull();
    expect(screen.queryByRole('button', { name: /target date/ })).toBeNull();
  });
});
