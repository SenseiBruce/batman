export function formatBudgetLeft(
  amount: number,
  formatAmount: (n: number) => string = (n) => `₹${n}`,
): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `Budget left: ${formatAmount(Math.round(n))}`;
}
