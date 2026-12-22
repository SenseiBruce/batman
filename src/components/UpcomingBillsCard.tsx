import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurrency } from '../contexts/CurrencyContext';
import { getSubscriptions } from '../services/subscriptionStorageService';
import type { Subscription } from '../services/subscriptionService';
import { localDay } from '../utils/localDate';
import {
  UPCOMING_BILL_DAYS,
  dueLabel,
  upcomingBills,
  upcomingBillsTotal,
} from '../utils/upcomingBills';

interface UpcomingBillsCardProps {
  /** Today as YYYY-MM-DD; defaults to the phone's date. For tests. */
  today?: string;
}

/** Shown on a bill: "Thu, 24 Dec". */
const shortDay = (day: string): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
};

/**
 * Subscriptions due in the next seven days, with their total, so a renewal
 * does not catch the user out. Hidden when nothing is due.
 */
export const UpcomingBillsCard: React.FC<UpcomingBillsCardProps> = ({
  today = localDay(new Date()),
}) => {
  const { formatAmount } = useCurrency();
  const [subs, setSubs] = useState<Subscription[]>([]);

  useEffect(() => {
    let active = true;
    getSubscriptions()
      .then((list) => {
        if (active) setSubs(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const bills = upcomingBills(subs, today);
  if (bills.length === 0) return null;
  const total = upcomingBillsTotal(bills);

  return (
    <section
      aria-labelledby="upcoming-bills-title"
      className="bg-gray-800 p-5 rounded-2xl shadow-lg border border-gray-700 mb-6"
      data-testid="upcoming-bills-card"
    >
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 id="upcoming-bills-title" className="text-white font-bold text-lg">
            Bills due soon
          </h3>
          <p className="text-gray-400 text-xs">
            Next {UPCOMING_BILL_DAYS} days · {bills.length} {bills.length === 1 ? 'bill' : 'bills'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-gray-400 text-xs">Total</p>
          <p className="text-white font-bold text-lg">{formatAmount(total)}</p>
        </div>
      </div>

      <ul className="space-y-3">
        {bills.map((bill) => (
          <li key={bill.id} className="flex justify-between items-center text-sm">
            <div>
              <p className="text-gray-200">{bill.merchant}</p>
              <p className="text-gray-500 text-xs">{shortDay(bill.dueDay)}</p>
            </div>
            <div className="text-right">
              <p className="text-white font-medium">{formatAmount(bill.amount)}</p>
              <p
                className={`text-xs ${bill.daysAway <= 1 ? 'text-orange-400' : 'text-gray-400'}`}
              >
                {dueLabel(bill.daysAway)}
              </p>
            </div>
          </li>
        ))}
      </ul>

      <Link
        to="/subscriptions"
        className="block mt-4 text-center text-sm text-blue-400 hover:text-blue-300"
      >
        See all subscriptions
      </Link>
    </section>
  );
};
