import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
  AnimatedProgressBar: ({ percentage }: any) => <div data-testid="bar" data-pct={percentage} />,
}));

const phone: Goal = {
  id: 'goal-1',
  name: 'New Phone',
  targetAmount: 20000,
  savedAmount: 5000,
  icon: '🎯',
  color: 'bg-blue-500',
  isCompleted: false,
};

const setup = (goals: Goal[] = [phone]) => {
  const props = {
    goals,
    onAddGoal: vi.fn(),
    onUpdateGoal: vi.fn(),
    onDeleteGoal: vi.fn(),
  };
  render(<GoalsWidget {...props} />);
  return props;
};

describe('GoalsWidget', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  });

  it('deletes a goal after confirming, without opening the savings prompt', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const prompt = vi.spyOn(window, 'prompt');
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Delete goal New Phone' }));
    expect(props.onDeleteGoal).toHaveBeenCalledWith('goal-1');
    expect(prompt).not.toHaveBeenCalled();
  });

  it('keeps the goal when the delete is cancelled', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Delete goal New Phone' }));
    expect(props.onDeleteGoal).not.toHaveBeenCalled();
  });

  it('refuses a goal with no usable target', () => {
    const props = setup([]);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Goal' }));
    fireEvent.change(screen.getByPlaceholderText('Goal Name (e.g. New Phone)'), {
      target: { value: 'Trip' },
    });
    fireEvent.change(screen.getByPlaceholderText('Target Amount (₹)'), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));
    expect(screen.getByRole('alert').textContent).toBe('Enter a target amount above 0.');
    expect(props.onAddGoal).not.toHaveBeenCalled();
  });

  it('creates a goal with a trimmed name and a numeric target', () => {
    const props = setup([]);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Goal' }));
    fireEvent.change(screen.getByPlaceholderText('Goal Name (e.g. New Phone)'), {
      target: { value: '  Trip  ' },
    });
    fireEvent.change(screen.getByPlaceholderText('Target Amount (₹)'), {
      target: { value: '15000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));
    expect(props.onAddGoal).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Trip', targetAmount: 15000, savedAmount: 0 })
    );
  });

  it('takes money out of a goal with a minus sign', () => {
    vi.spyOn(window, 'prompt').mockReturnValue('-1000');
    const props = setup();
    fireEvent.click(screen.getByText('New Phone'));
    expect(props.onUpdateGoal).toHaveBeenCalledWith({ ...phone, savedAmount: 4000 });
  });

  it('ignores an unreadable savings amount', () => {
    vi.spyOn(window, 'prompt').mockReturnValue('lots');
    const props = setup();
    fireEvent.click(screen.getByText('New Phone'));
    expect(props.onUpdateGoal).not.toHaveBeenCalled();
    expect(window.alert).toHaveBeenCalled();
  });

  it('shows 0% instead of NaN for a goal with a zero target', () => {
    setup([{ ...phone, targetAmount: 0 }]);
    expect(screen.getByText('0%')).toBeTruthy();
    expect(screen.getByTestId('bar').getAttribute('data-pct')).toBe('0');
  });
});
