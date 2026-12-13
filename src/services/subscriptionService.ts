import { Transaction } from '../types';

export interface Subscription {
    id: string; // generated id
    merchant: string;
    amount: number;
    lastPaymentDate: string; // ISO string
    nextDueDate: string; // ISO string
    frequencyDays: number; // e.g., 30
}

export interface Cadence {
    name: 'weekly' | 'monthly' | 'quarterly' | 'half-yearly' | 'yearly';
    days: number;
    /** Every gap between payments must be within this many days of `days`. */
    tolerance: number;
    /** Fewest payments needed before we call it recurring. */
    minPayments: number;
}

export const CADENCES: readonly Cadence[] = [
    { name: 'weekly', days: 7, tolerance: 2, minPayments: 3 },
    { name: 'monthly', days: 30, tolerance: 5, minPayments: 3 },
    { name: 'quarterly', days: 91, tolerance: 10, minPayments: 2 },
    { name: 'half-yearly', days: 182, tolerance: 15, minPayments: 2 },
    { name: 'yearly', days: 365, tolerance: 20, minPayments: 2 },
];

/** How far a price may move within one series (for example a plan price rise) and still count. */
const PRICE_CHANGE_TOLERANCE = 0.35;

const DAY_MS = 1000 * 60 * 60 * 24;

const toDay = (iso: string): string => new Date(iso).toISOString().split('T')[0];

const slug = (text: string): string =>
    text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'merchant';

/** The cadence whose window contains `days`, if any. */
export const cadenceFor = (days: number): Cadence | undefined =>
    CADENCES.find(c => Math.abs(days - c.days) <= c.tolerance);

const byDateAsc = (a: Transaction, b: Transaction) =>
    new Date(a.date).getTime() - new Date(b.date).getTime();

const gapsInDays = (sortedAsc: Transaction[]): number[] =>
    sortedAsc
        .slice(1)
        .map((t, i) => (new Date(t.date).getTime() - new Date(sortedAsc[i].date).getTime()) / DAY_MS);

/** Group payments whose amounts are within `tolerance` of the group's smallest amount. */
const clusterByAmount = (txs: Transaction[], tolerance: number): Transaction[][] => {
    const byAmount = txs.slice().sort((a, b) => a.amount - b.amount);
    const clusters: Transaction[][] = [];
    for (const tx of byAmount) {
        const current = clusters[clusters.length - 1];
        if (current && (tx.amount - current[0].amount) / current[0].amount <= tolerance) {
            current.push(tx);
        } else {
            clusters.push([tx]);
        }
    }
    return clusters.map(c => c.sort(byDateAsc));
};

/** Returns the cadence if every gap between these payments (oldest first) fits it. */
const matchCadence = (sortedAsc: Transaction[]): Cadence | undefined => {
    const gaps = gapsInDays(sortedAsc);
    if (gaps.length === 0) return undefined;
    return CADENCES.find(
        c =>
            sortedAsc.length >= c.minPayments &&
            gaps.every(gap => Math.abs(gap - c.days) <= c.tolerance)
    );
};

const MONTHS_PER_CYCLE: Partial<Record<Cadence['name'], number>> = {
    monthly: 1,
    quarterly: 3,
    'half-yearly': 6,
    yearly: 12,
};

/**
 * Month-based plans renew on the same day of the month (the 5th stays the 5th), clamped to
 * the month's last day; weekly plans add the average gap in days.
 */
const nextChargeDate = (last: Date, cadence: Cadence, avgGapDays: number): Date => {
    const months = MONTHS_PER_CYCLE[cadence.name];
    if (!months) return new Date(last.getTime() + avgGapDays * DAY_MS);
    const year = last.getUTCFullYear();
    const month = last.getUTCMonth() + months;
    const lastDayOfTarget = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(
        Date.UTC(
            year,
            month,
            Math.min(last.getUTCDate(), lastDayOfTarget),
            last.getUTCHours(),
            last.getUTCMinutes()
        )
    );
};

const amountsClose = (txs: Transaction[], tolerance: number): boolean => {
    const amounts = txs.map(t => t.amount);
    const min = Math.min(...amounts);
    return (Math.max(...amounts) - min) / min <= tolerance;
};

/**
 * Detect recurring subscriptions from a list of transactions.
 *
 * Payments to the same merchant are a subscription when every gap between them fits one
 * cadence (weekly, monthly, quarterly, half-yearly or yearly). Within a merchant, payments
 * are split by amount, so a monthly plan is still found among one-off purchases at the same
 * merchant. When all of a merchant's payments are regular and the price moved a little (a
 * plan price rise), they count as one series and the latest amount is used. A subscription
 * whose last payment is more than two cycles old is treated as cancelled and left out.
 *
 * `_frequencyDays` is kept so older callers still compile; every cadence is checked now.
 */
export const detectSubscriptions = (
    transactions: Transaction[],
    _frequencyDays = 30,
    amountTolerance = 0.1,
    now: Date = new Date()
): Subscription[] => {
    const expenseTx = transactions.filter(
        t =>
            t.type === 'debit' &&
            !t.isManual &&
            !t.isTransfer &&
            !t.isPending &&
            t.amount > 0 &&
            !Number.isNaN(new Date(t.date).getTime())
    );

    const groups = new Map<string, Transaction[]>();
    for (const t of expenseTx) {
        const key = (t.merchant || '').trim().toLowerCase();
        if (!key || key === 'unknown') continue;
        const list = groups.get(key) ?? [];
        list.push(t);
        groups.set(key, list);
    }

    const subs: Subscription[] = [];
    const usedIds = new Set<string>();
    // Names like "A&B" and "A B" share a slug, so number any repeat to keep ids unique.
    const uniqueId = (base: string): string => {
        let id = base;
        for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
        usedIds.add(id);
        return id;
    };

    for (const [merchantKey, txs] of groups) {
        const sortedAll = txs.slice().sort(byDateAsc);
        const candidates =
            matchCadence(sortedAll) && amountsClose(sortedAll, PRICE_CHANGE_TOLERANCE)
                ? [sortedAll]
                : clusterByAmount(txs, amountTolerance);

        const seenCadences = new Set<string>();
        for (const series of candidates) {
            const cadence = matchCadence(series);
            if (!cadence || seenCadences.has(cadence.name)) continue;

            const last = series[series.length - 1];
            const daysSinceLast = (now.getTime() - new Date(last.date).getTime()) / DAY_MS;
            if (daysSinceLast > 2 * cadence.days + cadence.tolerance) continue; // likely cancelled

            const gaps = gapsInDays(series);
            const avgGap = Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length);
            const nextDue = nextChargeDate(new Date(last.date), cadence, avgGap);

            seenCadences.add(cadence.name);
            subs.push({
                id: uniqueId(`sub-${slug(merchantKey)}-${cadence.name}`),
                merchant: last.merchant,
                amount: last.amount,
                lastPaymentDate: toDay(last.date),
                nextDueDate: nextDue.toISOString().split('T')[0],
                frequencyDays: avgGap,
            });
        }
    }

    return subs.sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
};

const sameSubscription = (a: Subscription, b: Subscription): boolean =>
    a.merchant.trim().toLowerCase() === b.merchant.trim().toLowerCase() &&
    cadenceFor(a.frequencyDays)?.name === cadenceFor(b.frequencyDays)?.name;

/**
 * Combine a fresh detection with what the user already has, so Refresh never deletes
 * subscriptions they added or edited.
 *
 * - A stored subscription that matches a detected one (same merchant and cadence) takes the
 *   detected amount, last payment and next due date when the detection saw a newer payment.
 *   Its name and frequency stay as the user set them.
 * - Detected subscriptions with no match are added.
 * - Stored subscriptions that were not detected are kept; the user can delete them.
 */
export const mergeDetectedSubscriptions = (
    existing: Subscription[],
    detected: Subscription[]
): Subscription[] => {
    const used = new Set<number>();
    const merged = existing.map(sub => {
        const index = detected.findIndex((d, i) => !used.has(i) && sameSubscription(sub, d));
        if (index === -1) return sub;
        used.add(index);
        const found = detected[index];
        const storedLast = new Date(sub.lastPaymentDate).getTime();
        const foundLast = new Date(found.lastPaymentDate).getTime();
        if (!Number.isNaN(storedLast) && foundLast <= storedLast) return sub;
        return {
            ...sub,
            amount: found.amount,
            lastPaymentDate: found.lastPaymentDate,
            nextDueDate: found.nextDueDate,
        };
    });
    const takenIds = new Set(merged.map(s => s.id));
    detected.forEach((d, i) => {
        if (used.has(i)) return;
        let id = d.id;
        while (takenIds.has(id)) id = `${id}-new`;
        takenIds.add(id);
        merged.push({ ...d, id });
    });
    return merged;
};
