/**
 * Bank, UPI and wallet SMS formats seen in India, written as synthetic examples.
 *
 * Every name, amount, account number, UPI handle and reference below is made up.
 * Only the shape of each message follows a real format. When a new bank format
 * breaks the parser, add an anonymized example here (replace digits, names and
 * handles) together with what it should parse to.
 */

export interface SmsFixture {
  /** What the format is, e.g. "HDFC UPI debit to a VPA". */
  name: string;
  body: string;
  /** null when the message must not become a transaction. */
  expected: {
    amount: number;
    type: 'debit' | 'credit';
    merchant?: string;
    /** YYYY-MM-DD taken from the body; omit when the body has no full date. */
    date?: string;
  } | null;
}

export const TRANSACTION_FIXTURES: SmsFixture[] = [
  {
    name: 'HDFC UPI debit to a VPA',
    body: 'HDFC Bank: Rs 245.00 debited from a/c **4821 on 05-11-25 to VPA chai.point@ybl(UPI Ref No 512345678901). Not you? Call on 18001234567 to report',
    expected: { amount: 245, type: 'debit', merchant: 'chai.point@ybl', date: '2025-11-05' },
  },
  {
    name: 'HDFC UPI debit to a handle without @bank',
    body: 'HDFC Bank: Rs 1500.00 debited from a/c **4821 on 06-11-25 to VPA add-moneywallet(UPI Ref No 512345678902). Not you? Call on 18001234567 to report',
    expected: { amount: 1500, type: 'debit', merchant: 'add-moneywallet', date: '2025-11-06' },
  },
  {
    name: 'HDFC "Sent" UPI with a merchant name and full date',
    body: 'Sent Rs.320.50 From HDFC Bank A/C *4821 To GREEN LEAF CAFE On 07/11/25 Ref 512345678903 Not You? Call 18001234567/SMS BLOCK UPI to 9000000000',
    expected: { amount: 320.5, type: 'debit', merchant: 'GREEN LEAF CAFE', date: '2025-11-07' },
  },
  {
    name: 'HDFC "Amt Sent" UPI with day and month only',
    body: 'Amt Sent Rs.89.00 From HDFC Bank A/C *4821 To ANITA RAO On 08-11 Ref 512345678904 Not You? Call 18001234567/SMS BLOCK UPI to 9000000000',
    expected: { amount: 89, type: 'debit', merchant: 'ANITA RAO' },
  },
  {
    name: 'UPI payment to a merchant whose name contains TRADERS',
    body: 'Sent Rs.640.00 From HDFC Bank A/C *4821 To SHIVAM TRADERS On 09/11/25 Ref 512345678905 Not You? Call 18001234567/SMS BLOCK UPI to 9000000000',
    expected: { amount: 640, type: 'debit', merchant: 'SHIVAM TRADERS', date: '2025-11-09' },
  },
  {
    name: 'UPI payment to a streaming service',
    body: 'Sent Rs.199.00 From HDFC Bank A/C *4821 To NETFLIX COM On 10/11/25 Ref 512345678906 Not You? Call 18001234567/SMS BLOCK UPI to 9000000000',
    expected: { amount: 199, type: 'debit', merchant: 'NETFLIX COM', date: '2025-11-10' },
  },
  {
    name: 'HDFC debit card with ISO date and balance',
    body: 'Spent Rs.412.5 From HDFC Bank Card x4821 At HILLTOP BAKERY On 2025-11-11:19:42:07 Bal Rs.52310.40 Not You? Call 18001234567/SMS BLOCK DC 4821 to 9000000000',
    expected: { amount: 412.5, type: 'debit', merchant: 'HILLTOP BAKERY', date: '2025-11-11' },
  },
  {
    name: 'HDFC "UPDATE" card standing instruction with month name and balance',
    body: 'UPDATE: INR 1,299.00 debited from HDFC Bank XX4821 on 12-NOV-25. Info: ME DC SI 400000XXXXXX4821 CLOUDNOTE INC. Avl bal:INR 1,04,220.15',
    expected: { amount: 1299, type: 'debit', merchant: 'CLOUDNOTE INC', date: '2025-11-12' },
  },
  {
    name: 'HDFC "UPDATE" ACH auto-debit',
    body: 'UPDATE: INR 25,000.00 debited from HDFC Bank XX4821 on 01-DEC-25. Info: ACH D- TP ACH SAFEFUND-7700112233. Avl bal:INR 2,15,640.00',
    expected: { amount: 25000, type: 'debit', merchant: 'SAFEFUND', date: '2025-12-01' },
  },
  {
    name: 'HDFC NEFT salary credit in lakhs',
    body: 'Update! INR 1,45,000.00 deposited in HDFC Bank A/c XX4821 on 30-NOV-25 for NEFT Cr-ABCD0123456-BRIGHTWAVE TECHNOLOGIES PVT LTD-ANITA RAO-ABCDN52334455667. Avl bal INR 2,60,640.00. Cheque deposits in A/C are subject to clearing',
    expected: {
      amount: 145000,
      type: 'credit',
      merchant: 'BRIGHTWAVE TECHNOLOGIES PVT LTD',
      date: '2025-11-30',
    },
  },
  {
    name: 'HDFC UPI credit from a VPA',
    body: 'Credit Alert! Rs.500.00 credited to HDFC Bank A/c XX4821 on 13-11-25 from VPA ravi.shah@okicici (UPI 512345678907)',
    expected: { amount: 500, type: 'credit', merchant: 'ravi.shah@okicici', date: '2025-11-13' },
  },
  {
    name: 'HDFC UPI credit by a linked account',
    body: 'HDFC Bank: Rs. 750.00 credited to a/c XXXXXX4821 on 14-11-25 by a/c linked to VPA 9000000001@upibank (UPI Ref No  512345678908).',
    expected: { amount: 750, type: 'credit', merchant: '9000000001@upibank', date: '2025-11-14' },
  },
  {
    name: 'Auto-debit towards a clearing corporation',
    body: 'INR 5000.00 debited to HDFC Bank A/C No XXXXXXXXXX4821 towards NATIONAL CLEARING CORP / 4455667  with UMRN HDFC0000000012345678',
    expected: { amount: 5000, type: 'debit', merchant: 'NATIONAL CLEARING CORP' },
  },
  {
    name: 'Paytm wallet payment with a link',
    body: 'Paid Rs. 240 to Blinkit from Paytm Payments Bank Wallet. View details https://paytm.me/Ab1-Cd2. Not you? Call 9000000002',
    expected: { amount: 240, type: 'debit', merchant: 'Blinkit' },
  },
  {
    name: 'Paytm balance payment with "Updated Balance"',
    body: 'Paid Rs. 186.40 to Swiggy from Paytm Balance. Updated Balance: Paytm Wallet- Rs 1203.60.',
    expected: { amount: 186.4, type: 'debit', merchant: 'Swiggy' },
  },
  {
    name: 'Pluxee meal wallet spend with balance',
    body: 'Rs. 230.00 spent from Pluxee  Meal wallet, card no.xx4821 on 15-11-2025 13:05:44 at FOOD COURT ONE . Avl bal Rs.1770.00. Not you call 18001234567',
    expected: { amount: 230, type: 'debit', merchant: 'FOOD COURT ONE', date: '2025-11-15' },
  },
  {
    name: 'Pluxee reward wallet spend',
    body: 'Rs. 999.00 spent from Pluxee Reward wallet, card no.xx4821 on 16-11-2025 18:21:10 at BOOKNOOK . Avl bal Rs.1.00. Not you call 18001234567',
    expected: { amount: 999, type: 'debit', merchant: 'BOOKNOOK', date: '2025-11-16' },
  },
  {
    name: 'slice UPI payment with month-name date',
    body: 'Rs. 150 sent from slice account on 17-Nov-25 to SALEEM KHAN. Avl Bal : 4210.55. Not you? Call 900-0000-0003 - slice',
    expected: { amount: 150, type: 'debit', merchant: 'SALEEM KHAN', date: '2025-11-17' },
  },
  {
    name: 'Bank of India transfer debit',
    body: 'BOI -  Rs 1200.00 Debited(TRF) 512345678909/123456 in your Ac XX4821 on 18-11-2025. .Avl BalRs 33100.00.',
    expected: { amount: 1200, type: 'debit', date: '2025-11-18' },
  },
  {
    name: 'Small-bank credit with full date',
    body: 'Your account XX4821 is credited with INR 42.10 on 19-11-2025. Info:00112233445566:Int.Pd:19-11-25.The Curr bal is  5042.10. EXAMPLE BANK.',
    expected: { amount: 42.1, type: 'credit', date: '2025-11-19' },
  },
  {
    name: 'Salary credit mentioning the bank app',
    body: 'Hi, salary of INR 82,500.00 is credited to HDFC Bank A/c XX4821 on 30-11-25. Track it on the HDFC Bank app.',
    expected: { amount: 82500, type: 'credit', date: '2025-11-30' },
  },
  {
    name: 'Debit card spend at a music service',
    body: 'Alert!You have spent Rs.119 On HDFC Bank Debit Card xx4821 At SPOTIFY On 2025-11-20:08:00:01',
    expected: { amount: 119, type: 'debit', merchant: 'SPOTIFY', date: '2025-11-20' },
  },
  {
    name: 'Biller confirming a bill payment',
    body: 'We have received a payment of Rs.499.0 towards your RideWallet Postpaid Account. Your available limit is Rs.2500.',
    expected: { amount: 499, type: 'debit' },
  },
];

export const NON_TRANSACTION_FIXTURES: SmsFixture[] = [
  {
    name: 'Balance summary that leads with the balance',
    body: 'Avl Bal Rs. 12000. Last txn Rs. 500 spent at Swiggy.',
    expected: null,
  },
  {
    name: 'Upcoming mandate reminder',
    body: 'HDFC Bank: Upcoming mandate set for 21/11/25 10:00 AM ,your account will be debited with Rs 299.00towards CLOUDNOTE for Subscription.kindly maintain sufficient Balance',
    expected: null,
  },
  {
    name: 'Collect request that has not been approved',
    body: 'ShopKart has requested money from you on your UPI app. On approving the request, INR 1499.00 will be debited from your A/c. To approve, visit https://example.invalid/approve - Example Bank',
    expected: null,
  },
  {
    name: 'Loan offer with an amount in lakhs',
    body: 'Up to Rs.5,00,000 is ready to be credited. EMI from Rs.999. Apply now: https://example.invalid/loan',
    expected: null,
  },
  {
    name: 'OTP',
    body: 'OTP 482193 for a txn of Rs. 1200 at SHOPKART. Do not share it with anyone.',
    expected: null,
  },
  {
    name: 'Provident fund passbook balance',
    body: 'Dear member, your passbook balance against ABCDE0012345000001 is Rs. 2,15,300/-. Contribution of Rs. 3,600/- for due month 112025 has been received.',
    expected: null,
  },
  {
    name: 'Declined card transaction',
    body: 'Txn of Rs.2500.00 on HDFC Bank Card x4821 at SHOPKART declined due to insufficient balance.',
    expected: null,
  },
  {
    name: 'Stock trade confirmation',
    body: 'Rs. 5000 debited for equity trade on NSE in your demat account. Ref 512345678910.',
    expected: null,
  },
  {
    name: 'Promotional credit-card limit message',
    body: 'Congratulations! You have a credit limit of up to Rs.2,00,000 waiting. Click https://example.invalid to claim.',
    expected: null,
  },
];
