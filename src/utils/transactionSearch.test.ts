import { describe, expect, it } from 'vitest';
import { matchesTransactionSearch } from './transactionSearch';

// Made-up transaction.
const tx = {
  merchant: 'Cafe Example',
  category: 'Food & Dining',
  amount: 450,
  note: 'Team lunch with Riya',
};

describe('matchesTransactionSearch', () => {
  it('matches everything when the search is blank', () => {
    expect(matchesTransactionSearch(tx, '')).toBe(true);
    expect(matchesTransactionSearch(tx, '   ')).toBe(true);
  });

  it('matches the merchant, category and amount, ignoring case', () => {
    expect(matchesTransactionSearch(tx, 'cafe')).toBe(true);
    expect(matchesTransactionSearch(tx, 'DINING')).toBe(true);
    expect(matchesTransactionSearch(tx, '45')).toBe(true);
  });

  it('matches words in the note', () => {
    expect(matchesTransactionSearch(tx, 'team lunch')).toBe(true);
    expect(matchesTransactionSearch(tx, ' riya ')).toBe(true);
  });

  it('does not match words found nowhere', () => {
    expect(matchesTransactionSearch(tx, 'rent')).toBe(false);
    expect(matchesTransactionSearch({ ...tx, note: undefined }, 'lunch')).toBe(false);
  });
});
