export function formatSpendingForecast(input: {
  monthLabel: string;
  projectedTotal: number;
  overBudget: boolean;
  totalBudget: number;
  dailyAvg: number;
  dayOfMonth: number;
  daysInMonth: number;
  formatAmount?: (n: number) => string;
}): string {
  const format = input.formatAmount ?? ((n: number) => `₹${n}`);
  const rupee = (n: number) => format(Math.round(n));
  const status = input.overBudget ? 'Projected Overspend' : 'On Track';
  return [
    `Spending forecast (${input.monthLabel}): ${rupee(input.projectedTotal)} projected — ${status}`,
    `Budget: ${rupee(input.totalBudget)} · Daily avg: ${rupee(input.dailyAvg)} · Day ${input.dayOfMonth} of ${input.daysInMonth}`,
  ].join('\n');
}
