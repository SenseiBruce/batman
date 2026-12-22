import type { SplitExpense } from '../types';

const nameKey = (name: string) => name.trim().toLowerCase();
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface SettleUpLine {
  /** The person's name as first written in a split. */
  name: string;
  /** Their unpaid shares of splits you paid. */
  theyOwe: number;
  /** Unpaid shares of splits someone else paid, the same way Friends counts "you owe". */
  youOwe: number;
  /** theyOwe minus youOwe: above 0 they pay you, below 0 you pay them. */
  net: number;
  /** How many unpaid shares this covers. */
  shares: number;
}

/**
 * One line per person across every split, matched by name the same way friend
 * balances are, so a friend's shares from different splits add up and what you
 * owe each other nets out.
 */
export function settleUpLines(splits: SplitExpense[]): SettleUpLine[] {
  const lines = new Map<string, SettleUpLine>();
  for (const split of splits) {
    for (const p of split.participants) {
      if (p.paid || !(p.amount > 0)) continue;
      const key = nameKey(p.name);
      if (!key) continue;
      const line = lines.get(key) ?? { name: p.name.trim(), theyOwe: 0, youOwe: 0, net: 0, shares: 0 };
      if (split.paidBy === 'me') line.theyOwe = round2(line.theyOwe + p.amount);
      else line.youOwe = round2(line.youOwe + p.amount);
      line.shares += 1;
      line.net = round2(line.theyOwe - line.youOwe);
      lines.set(key, line);
    }
  }
  return [...lines.values()].sort(
    (a, b) => Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name),
  );
}

/**
 * Mark every unpaid share of one person as paid, in every split. Returns only the
 * splits that changed; a split whose shares are now all paid is marked settled.
 */
export function settleUpWith(splits: SplitExpense[], name: string, when: Date = new Date()): SplitExpense[] {
  const key = nameKey(name);
  const stamp = when.toISOString();
  const changed: SplitExpense[] = [];
  for (const split of splits) {
    if (!split.participants.some((p) => !p.paid && nameKey(p.name) === key)) continue;
    const participants = split.participants.map((p) =>
      !p.paid && nameKey(p.name) === key ? { ...p, paid: true, paidDate: stamp } : p,
    );
    const allPaid = participants.every((p) => p.paid);
    changed.push({
      ...split,
      participants,
      isSettled: allPaid,
      settledDate: allPaid ? stamp : undefined,
    });
  }
  return changed;
}

/** Text to share in a group chat: who pays whom, and where you stand overall. */
export function formatSettleUpSummary(lines: SettleUpLine[], format: (amount: number) => string): string {
  const open = lines.filter((l) => l.net !== 0);
  if (open.length === 0) return 'Settle-up: everyone is square.';
  const rows = open.map((l) =>
    l.net > 0 ? `- ${l.name} pays me ${format(l.net)}` : `- I pay ${l.name} ${format(-l.net)}`,
  );
  const total = round2(open.reduce((sum, l) => sum + l.net, 0));
  const overall =
    total > 0 ? `Overall I get back ${format(total)}.` : total < 0 ? `Overall I pay ${format(-total)}.` : 'Overall it evens out.';
  return ['Settle-up', ...rows, overall].join('\n');
}
