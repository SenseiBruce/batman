export function formatRemainingDaily(
  budgetLeft: number,
  daysLeft: number,
  formatAmount: (n: number) => string = (n) => `₹${n}`,
): string {
  if (!Number.isFinite(budgetLeft) || !Number.isFinite(daysLeft) || daysLeft <= 0) {
    return 'Remaining per day: n/a';
  }
  return `Remaining per day: ${formatAmount(Math.round(budgetLeft / daysLeft))}`;
}
