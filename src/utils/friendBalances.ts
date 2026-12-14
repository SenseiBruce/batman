import { Friend, SplitExpense } from '../types';

const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * Work out each friend's balance from the current splits. Every split gives
 * its participants new ids, so people are matched by name, the same way a
 * friend is created from a participant.
 */
export function computeFriendBalances(splits: SplitExpense[], friends: Friend[]): Friend[] {
  const balances = new Map<string, { owed: number; owing: number }>();

  for (const split of splits) {
    for (const participant of split.participants) {
      if (participant.paid) continue;
      const key = nameKey(participant.name);
      const balance = balances.get(key) ?? { owed: 0, owing: 0 };
      if (split.paidBy === 'me') balance.owed += participant.amount;
      else balance.owing += participant.amount;
      balances.set(key, balance);
    }
  }

  return friends.map((friend) => {
    const balance = balances.get(nameKey(friend.name)) ?? { owed: 0, owing: 0 };
    return { ...friend, totalOwed: balance.owed, totalOwing: balance.owing };
  });
}
