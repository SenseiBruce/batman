export function formatAvgDaily(
  amount: number,
  formatAmount: (n: number) => string = (n) => `₹${n}`,
): string {
  const n = Number.isFinite(amount) ? amount : 0;
  return `Avg/day: ${formatAmount(Math.round(n))}`;
}
