export function formatExpenses(
  amount: number,
  formatAmount: (n: number) => string = (n) => `₹${n}`,
): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `Expenses: ${formatAmount(Math.round(n))}`;
}
