// src/services/smsService.ts
import { Preferences } from '@capacitor/preferences';
import { SecureStorageService } from './secureStorageService';
import { Transaction } from '../types';
import { CATEGORY_KEYWORDS } from '../constants';
import { registerPlugin, Capacitor } from '@capacitor/core';
import { GeminiCategorizationService } from './geminiCategorizationService';
import { MerchantLearningService } from './merchantLearningService';
import { loadGeminiKey, onGeminiKeyChange } from './geminiKeyStore';
import { log } from '../utils/logger';

// Register the SMS Reader plugin
interface SMSReaderPlugin {
  checkPermissions(): Promise<any>;
  requestPermissions(): Promise<any>;
  getMessages(options: any): Promise<any>;
}

const SMSReader = registerPlugin<SMSReaderPlugin>('MessageReader');

/** Helper: Detect personal name patterns for Personal Transfers */
export function hasPersonNamePattern(merchant: string): boolean {
  const patterns = [
    /^[A-Z][a-z]+\s+[A-Z][a-z]+$/,
    /kumar|singh|sharma|prasad|pal|verma|gupta|jain|reddy|nair|iyer|agarwal/i,
    /^mr\.|^mrs\.|^ms\./i,
    /^\w+\s+\w+$/,
  ];
  return patterns.some((p) => p.test(merchant));
}

/** Smart categorization based on amount, merchant and heuristics */
export function smartCategorize(
  merchant: string,
  amount: number,
  smsBody: string,
  fallback: string
): string {
  // Large amounts likely investments or big purchases
  if (amount > 50000) {
    if (/sip|mutual|stock|equity|investment/i.test(smsBody)) return 'Investments';
    if (/furniture|electronics|appliance/i.test(smsBody)) return 'Shopping';
  }
  // Round amounts with personal names → Personal Transfers
  if (amount % 100 === 0 && amount >= 100 && amount <= 5000 && hasPersonNamePattern(merchant)) {
    return 'Personal Transfers';
  }
  // Meal cards always Food & Dining
  if (/pluxee|sodexo|eternal/i.test(merchant)) return 'Food & Dining';
  // Small unknown amounts → UPI Transactions
  if (amount < 50 && fallback === 'Other') return 'UPI Transactions';
  return fallback;
}

/**
 * Gemini service for AI categorisation, built from the key in secure storage.
 * It is created on first use and rebuilt when the key changes in Settings,
 * so a key saved after the app started is picked up without a restart.
 */
let geminiServicePromise: Promise<GeminiCategorizationService | null> | null = null;
onGeminiKeyChange(() => {
  geminiServicePromise = null;
});
function getGeminiService(): Promise<GeminiCategorizationService | null> {
  if (!geminiServicePromise) {
    geminiServicePromise = loadGeminiKey()
      .then((key) => (key ? new GeminiCategorizationService(key) : null))
      .catch((e) => {
        log.error('smsService', 'Could not load Gemini key', e);
        return null;
      });
  }
  return geminiServicePromise;
}

/** For tests: forget the cached Gemini service. */
export function resetGeminiServiceForTests() {
  geminiServicePromise = null;
}

/** Record a user correction for future learning */
export async function recordCategoryCorrection(merchant: string, userCategory: string) {
  const key = 'category_corrections';
  const { value } = await Preferences.get({ key });
  let corrections: Array<{ merchant: string; category: string; timestamp: string }> = [];
  if (value) {
    try {
      corrections = JSON.parse(value);
    } catch {
      corrections = [];
    }
  }
  corrections.push({ merchant, category: userCategory, timestamp: new Date().toISOString() });
  await Preferences.set({ key, value: JSON.stringify(corrections) });
}

/** Retrieve learned category for a merchant */
async function getLearnedCategory(merchant: string): Promise<string | null> {
  const learned = await MerchantLearningService.getLearnedCategory(merchant);
  if (learned) return learned;

  // Legacy Preferences key from older builds that never wrote MerchantLearningService
  const { value } = await Preferences.get({ key: 'category_corrections' });
  if (!value) return null;
  try {
    const corrections: Array<{ merchant: string; category: string; timestamp: string }> =
      JSON.parse(value);
    const match = corrections.find((c) => c.merchant.toLowerCase() === merchant.toLowerCase());
    return match ? match.category : null;
  } catch {
    return null;
  }
}

/** Request SMS permissions (READ_SMS, RECEIVE_SMS) at runtime. */
export async function requestSmsPermissions(): Promise<boolean> {
  try {
    log.info('smsService', '🔐 Checking SMS permissions...');
    const status = await SMSReader.checkPermissions();
    log.info('smsService', 'Permission status:', JSON.stringify(status));
    if (
      status &&
      (status.read === 'granted' || status === 'granted' || status.messages === 'granted')
    ) {
      log.info('smsService', '✅ SMS permissions already granted');
      return true;
    }
    log.info('smsService', '📱 Requesting SMS permissions...');
    const result = await SMSReader.requestPermissions();
    log.info('smsService', 'Permission result:', JSON.stringify(result));
    const granted = result && (result.read === 'granted' || result === 'granted');
    log.info('smsService', granted ? '✅ Permissions granted' : '❌ Permissions denied');
    return granted;
  } catch (e) {
    log.error('smsService', 'SMS permission error:', e);
    return false;
  }
}

export async function checkSmsPermissionsOnly(): Promise<boolean> {
  try {
    const status = await SMSReader.checkPermissions();
    return (
      status && (status.read === 'granted' || status === 'granted' || status.messages === 'granted')
    );
  } catch {
    return false;
  }
}

// ==================== SMS PARSING HELPERS ====================
// These are pure functions so the bank-format fixtures in
// smsService.fixtures.test.ts can pin their behaviour.

/** Amount after Rs/INR/₹. Accepts Indian digit grouping (1,23,456.78) and one decimal. */
const AMOUNT_REGEX = /(?:Rs\.?|INR|₹)\s?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i;

/** Words that mark a message as marketing or security, whatever else it says. */
const HARD_SPAM_REGEX =
  /\b(?:otp|one[- ]time password|password|verification code|log ?in|authenticat\w*|pre[- ]?approved|loan approved|get loan|apply now|limited time|hurry|congrat\w*|winner|prize|offers?|discount|cashback|free cash)\b/i;

/**
 * Words that usually mean marketing, but also appear in real alerts
 * (a Paytm receipt links to paytm.me, a debit can go to Netflix or "ROCKING DEALS").
 * They only reject a message that does not look like a bank/wallet alert.
 */
const SOFT_SPAM_REGEX =
  /\b(?:click|deals?|sale|save|expires|validity|download|install|app|rewards?|good news|boost|instant funds|personal loan|credit card offer|jiohotstar|netflix|amazon prime|spotify)\b|https?:|\.com\b|\.in\b/i;

/** Something an account, card or wallet alert always mentions. */
const ALERT_MARKER_REGEX =
  /\b(?:a\/c|acct|account|ac|card|wallet|upi|vpa|ref|paytm|slice|pluxee)\b|(?:\bx+|\*+)\d{3,6}\b/i;

/** Money that has not moved yet: requests, reminders, mandates, offers of credit. */
const NOT_YET_REGEX =
  /will be (?:debited|credited|deducted)|has requested|requested money|request (?:of|from)|ready to be credited|upcoming|\bis due\b|\bdue (?:on|date)\b|autopay|mandate|standing instruction/i;

const NOT_A_TXN_REGEX =
  /passbook balance|transaction\s+check\s+alert|we\s+tried\s+to\s+contact|\b(?:failed|declined|unsuccessful)\b/i;

const MARKET_REGEX = /\b(?:trade|traded|bse|nse|equity|derivatives?|stocks?)\b|\bsip\s+purchase\b/i;

const TXN_VERB_REGEX =
  /\b(?:sent|spent|debited|credited|received|paid|withdrawn|transferred|deposited)\b/i;

const DEBIT_VERB_REGEX = /\b(?:sent|debited|spent|paid|withdrawn|withdrawal|deducted)\b/i;
const CREDIT_VERB_REGEX = /\b(?:credited|received|added|deposited|deposit|refund(?:ed)?)\b/i;

/** Returns the amount in rupees, or null when the message carries none. */
export function extractAmount(smsBody: string): number | null {
  const match = smsBody.match(AMOUNT_REGEX);
  if (!match) return null;
  const amount = parseFloat(match[1].replace(/,/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

/** True when the SMS reports money that actually moved in or out of an account. */
export function isTransactionSms(smsBody: string): boolean {
  if (HARD_SPAM_REGEX.test(smsBody)) return false;
  const isAlert = ALERT_MARKER_REGEX.test(smsBody);
  if (!isAlert && SOFT_SPAM_REGEX.test(smsBody)) return false;
  if (NOT_YET_REGEX.test(smsBody)) return false;
  if (NOT_A_TXN_REGEX.test(smsBody)) return false;
  if (MARKET_REGEX.test(smsBody)) return false;
  if (!TXN_VERB_REGEX.test(smsBody)) return false;

  // Balance summaries lead with the balance ("Avl Bal Rs. 12000. Last txn ...").
  // Debit alerts that end with "Avl bal: INR ..." lead with the transaction and are kept.
  const amountMatch = AMOUNT_REGEX.exec(smsBody);
  if (!amountMatch) return false;
  const before = smsBody.slice(Math.max(0, amountMatch.index - 30), amountMatch.index);
  if (/\b(?:bal|balance)\b[\s:.-]*(?:is\s*)?$/i.test(before)) return false;
  return true;
}

/** Debit or credit, decided by whichever verb comes first in the message. */
export function extractType(smsBody: string): 'debit' | 'credit' {
  // A biller confirming it got your payment ("We have received a payment of Rs.499 towards
  // your postpaid account") is money you paid out.
  if (/\breceived (?:a |your )?payment\b/i.test(smsBody)) return 'debit';
  const debit = smsBody.search(DEBIT_VERB_REGEX);
  const credit = smsBody.search(CREDIT_VERB_REGEX);
  if (credit === -1) return 'debit';
  if (debit === -1) return 'credit';
  return credit < debit ? 'credit' : 'debit';
}

// A UPI handle, with or without "@bank" ("chai.point@ybl", "add-moneypaytm").
const VPA = '([^\\s()]+?)';
const NAME = "([A-Za-z0-9][A-Za-z0-9 .&'*_\\-]*?)";

/** Ordered: the first pattern that matches names the counterparty. */
const MERCHANT_PATTERNS: RegExp[] = [
  new RegExp(`\\b(?:to|from|linked to) VPA\\s+${VPA}(?=[\\s()]|\\.?$|\\.\\s)`, 'i'),
  // HDFC UPI: "Sent Rs.120.00 From HDFC Bank A/C *1234 To CHAI POINT On 05/11/25"
  new RegExp(`\\bTo\\s+(?!(?:your|a\\/c|ac|vpa)\\b)${NAME}\\s+On\\b`, 'i'),
  // Paytm: "Paid Rs. 240 to Blinkit from Paytm Balance"
  new RegExp(
    `\\bPaid\\s+(?:Rs\\.?|INR|₹)\\s?[\\d,.]+\\s+to\\s+${NAME}(?:\\s+(?:from|with|via)\\b|\\.\\s|$)`,
    'i'
  ),
  // Cards and meal wallets: "Spent Rs.450 From HDFC Bank Card x1234 At CAFE On ...", "... at BLINKIT . Avl bal"
  new RegExp(`\\bAt\\s+${NAME}\\s*(?:\\bOn\\b|\\.\\s|\\.?\\s*Avl\\b|\\s+Bal\\b|\\.?$)`, 'i'),
  // slice / generic "sent ... to NAME."
  new RegExp(
    `\\bto\\s+(?!(?:your|a\\/c|ac|vpa|report|beneficiary|clearing)\\b)${NAME}(?:\\s+(?:on|ref|via|from|with)\\b|\\.\\s|\\.?\\s*Avl\\b|\\.?$)`,
    'i'
  ),
  // Auto-debits: "debited ... towards INDIAN CLEARING CORP / 123 with UMRN"
  new RegExp(`\\btowards\\s+${NAME}(?:\\s+(?:with|for|on)\\b|\\s*\\/|\\.\\s|\\.?$)`, 'i'),
  // NEFT credits: "for NEFT Cr-ABCD0123456-ACME TECHNOLOGY PVT LTD-ANITA RAO-..."
  /\bNEFT Cr-[A-Z0-9]+-([^-]+?)\s*-/i,
  // HDFC "UPDATE:" alerts: "Info: ME DC SI 123456XXXXXX1234 GOOGLE CLOUD. Avl bal" / "Info: ACH D- TP ACH ACME-123."
  /\bInfo:\s*(?:ME DC SI\s+\S+\s+|ACH D-\s*TP ACH\s+)([A-Za-z][A-Za-z0-9 &,'-]*?)(?:-\d+)?\s*\.{1,2}(?:\s|$)/i,
  // "credited to a/c XX1234 on 05-11-25 by RAVI SHAH."
  new RegExp(`\\bby\\s+(?!a\\/c\\b)${NAME}(?:\\s*\\(|\\.\\s|\\.?$)`, 'i'),
];

const JUNK_MERCHANT = /^(?:report|clearing|you|your|a|ac|the|beneficiary|meal wallet|\d+)$/i;

/** Counterparty name or UPI handle, or null when none can be read. */
export function extractMerchant(smsBody: string): string | null {
  for (const pattern of MERCHANT_PATTERNS) {
    const match = smsBody.match(pattern);
    if (!match || !match[1]) continue;
    const name = match[1]
      .replace(/\s+/g, ' ')
      .replace(/[\s.*-]+$/, '')
      .trim();
    if (!name || JUNK_MERCHANT.test(name)) continue;
    if (/^\d{10}$/.test(name)) continue;
    return name.includes('@') ? name.toLowerCase() : name;
  }
  return null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function toDateString(year: number, month: number, day: number): string | null {
  if (year < 100) year += year < 50 ? 2000 : 1900;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Transaction date written in the SMS body as YYYY-MM-DD, or null.
 * Understands 2025-11-05, 05-NOV-25 / 05Nov2025 and 05-11-25 / 05/11/2025.
 */
export function extractSmsDate(smsBody: string): string | null {
  const iso = smsBody.match(/\b(\d{4})-(\d{2})-(\d{2})(?!\d)/);
  if (iso) return toDateString(+iso[1], +iso[2], +iso[3]);

  const named = smsBody.match(
    /\b(\d{1,2})[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[- ]?(\d{4}|\d{2})\b/i
  );
  if (named) {
    return toDateString(+named[3], MONTHS.indexOf(named[2].toLowerCase()) + 1, +named[1]);
  }

  const numeric = smsBody.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4}|\d{2})\b/);
  if (numeric) return toDateString(+numeric[3], +numeric[2], +numeric[1]);
  return null;
}

/**
 * Parse a raw SMS text into a Transaction object.
 * Set `useAi` to ask Gemini about a message the rules leave as Other. It is
 * off by default: SMS sync parses with rules first and then sends all unknown
 * messages to Gemini in one batch, which is one request instead of one per SMS.
 */
export async function parseSmsToTransaction(
  smsBody: string,
  smsDate: string,
  smsFrom: string,
  options: { useAi?: boolean } = {}
): Promise<Transaction | null> {
  // ==================== FILTERING ====================
  if (!isTransactionSms(smsBody)) return null;

  // ==================== PARSING ====================
  const refRegex = /(?:Ref(?:\s?no)?|Reference|Txn(?:\s?ID)?)[:\s]+([A-Z0-9]+)/i;

  const amount = extractAmount(smsBody);
  if (amount === null) return null;
  const type = extractType(smsBody);

  // ---- Merchant extraction ----
  let merchant = extractMerchant(smsBody) || smsFrom || 'Unknown';
  // ---- Normalization ----
  // For a UPI handle, match aliases against the name part only: "@ptyes" names a bank, not a payee.
  const merchantLower = merchant.toLowerCase().split('@')[0];
  const MERCHANT_MAPPING: Record<string, string> = {
    ptaxis: 'Paytm Taxi',
    ptyes: 'Paytm',
    bigtree: 'BookMyShow',
    'bigtree entertainment': 'BookMyShow',
    'pvr inox': 'PVR INOX',
    'pvr inox limited': 'PVR INOX',
    'sriitoma gaming': 'Gaming',
    'eternal limited': 'Meal Card (Pluxee)',
    'eternal lim': 'Meal Card (Pluxee)',
    pluxee: 'Meal Card (Pluxee)',
    sodexo: 'Meal Card (Sodexo)',
    'bhoj restaurant': 'Bhoj Restaurant',
    'connaught plaza restaur': 'Connaught Plaza',
    indmoney: 'INDmoney',
    indstocks: 'INDstocks',
    'valid upi unit of indstocks': 'INDstocks',
    blinkit: 'Blinkit',
    bigbasket: 'BigBasket',
    airtel: 'Airtel',
    'hsquare sports': 'HSQUARE Sports',
    'ranco dental clinic': 'Ranco Dental Clinic',
    'shree ambica medicos': 'Ambica Medicos',
    'khurana crockery corner': 'Khurana Crockery',
  };
  for (const [key, val] of Object.entries(MERCHANT_MAPPING)) {
    if (merchantLower.includes(key)) {
      merchant = val;
      break;
    }
  }

  // ---- Date parsing ----
  // Date written in the body wins (midnight UTC); otherwise keep the SMS timestamp.
  const bodyDate = extractSmsDate(smsBody);
  const isoDate = bodyDate
    ? new Date(bodyDate + 'T00:00:00.000Z').toISOString()
    : new Date(smsDate).toISOString();

  // ---- Category determination ----
  // 1. Learned corrections
  const learned = await getLearnedCategory(merchant);
  let category = learned || 'Other';
  if (!learned) {
    // 2. Keyword based
    const lowerMerchant = (merchant || '').toLowerCase();
    for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
      if (keywords.some((k) => lowerMerchant.includes(k))) {
        category = cat;
        break;
      }
    }
    // 3. Smart rules
    category = smartCategorize(merchant, amount, smsBody, category);
    // 4. Gemini fallback
    const geminiService = category === 'Other' && options.useAi ? await getGeminiService() : null;
    if (category === 'Other' && geminiService) {
      const availableCategories = Object.keys(CATEGORY_KEYWORDS);
      try {
        const aiCat = await geminiService.categorizeTransaction({
          merchant,
          amount,
          smsBody,
          availableCategories,
        });
        if (aiCat && aiCat !== 'Other') category = aiCat;
      } catch (e) {
        log.error('smsService', 'Gemini error', e);
      }
    }
  }

  // ---- Unique ID ----
  const refMatch = smsBody.match(refRegex);
  let id: string;
  if (refMatch && refMatch[1]) {
    id = `sms-${refMatch[1]}`;
  } else {
    const unique = `${smsBody}|${isoDate}|${smsFrom}`;
    let hash = 0;
    for (let i = 0; i < unique.length; i++) {
      const ch = unique.charCodeAt(i);
      hash = (hash << 5) - hash + ch;
      hash = hash & hash;
    }
    id = `sms-${Math.abs(hash)}`;
  }

  const tx: Transaction = {
    id,
    amount,
    type,
    category,
    merchant,
    date: isoDate,
    isManual: false,
    rawSms: smsBody,
    isPending: true, // NEW: All SMS transactions start as pending review
  };
  return tx;
}

/** Initialize SMS reading and return all parsed transactions. */
export async function fetchAllSmsTransactions(): Promise<Transaction[]> {
  if (Capacitor.getPlatform() === 'ios') {
    log.info('smsService', '🍎 iOS detected: SMS reading is not supported. Skipping.');
    return [];
  }
  const granted = await requestSmsPermissions();
  if (!granted) {
    log.warn('smsService', 'SMS permissions not granted');
    throw new Error('SMS permissions not granted');
  }
  try {
    // Optimization: Incremental Sync
    const lastSyncTimeStr = await SecureStorageService.get<string>('last_sms_sync_time');
    const lastSyncTime = lastSyncTimeStr ? parseInt(lastSyncTimeStr) : 0;

    // If first run, maybe limit to last 6 months to avoid massive initial load?
    // For now, we'll fetch all if it's the first time, but subsequent runs will be fast.
    const filter: any = {};
    if (lastSyncTime > 0) {
      // Safety Buffer: Go back 24 hours to catch late-arriving messages or timezone shifts
      const safetyBuffer = 24 * 60 * 60 * 1000;
      const fetchFrom = lastSyncTime - safetyBuffer;

      log.info(
        'smsService',
        `🕒 Incremental Sync: Fetching SMS after ${new Date(fetchFrom).toLocaleString()}`
      );
      filter.minDate = fetchFrom;
    } else {
      log.info('smsService', '🕒 First Sync: Fetching all SMS messages...');
    }

    const result = await SMSReader.getMessages(filter);
    const messages: Array<{ body: string; date: number; address: string }> = result?.messages || [];
    log.info('smsService', `📱 Found ${messages.length} new SMS messages`);

    const transactions: Transaction[] = [];
    const unknownTransactions: { index: number; tx: Transaction }[] = [];

    // Track max date to update sync time
    let maxDate = lastSyncTime;

    // 1. Initial Parse (Keywords + Smart Rules)
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      // Ensure we update maxDate
      if (msg.date > maxDate) maxDate = msg.date;

      const tx = await parseSmsToTransaction(
        msg.body,
        new Date(msg.date).toISOString(),
        msg.address
      );
      if (tx) {
        // First Sync (lastSyncTime == 0) -> Auto Approve (isPending = false)
        // Incremental Sync -> Require Review (isPending = true)
        tx.isPending = lastSyncTime > 0;
        transactions.push(tx);
        if (tx.category === 'Other') {
          unknownTransactions.push({ index: transactions.length - 1, tx });
        }
      }
    }

    // 2. Batch AI Categorization (if enabled and needed)
    const geminiService = unknownTransactions.length > 0 ? await getGeminiService() : null;
    if (unknownTransactions.length > 0 && geminiService) {
      log.info(
        'smsService',
        `🤖 AI Categorizing ${unknownTransactions.length} unknown transactions...`
      );

      // Prepare batch items
      const batchItems = unknownTransactions.map((item) => ({
        id: item.tx.id,
        merchant: item.tx.merchant,
        amount: item.tx.amount,
        smsBody: item.tx.rawSms,
      }));

      const availableCategories = Object.keys(CATEGORY_KEYWORDS);

      // Call Gemini in batch
      const categorizedMap = await geminiService.categorizeBatch(batchItems, availableCategories);

      // Update transactions with AI results
      for (const item of unknownTransactions) {
        const newCategory = categorizedMap[item.tx.id];
        if (newCategory && newCategory !== 'Other') {
          transactions[item.index].category = newCategory;
          // Optional: Learn this correction automatically?
          // await recordCategoryCorrection(item.tx.merchant, newCategory);
        }
      }
      log.info('smsService', `✅ AI Categorization complete.`);
    }

    log.info('smsService', `📊 Parsed ${transactions.length} valid transactions`);

    // Update last sync time
    if (maxDate > lastSyncTime) {
      await SecureStorageService.set('last_sms_sync_time', maxDate.toString());
    }

    return transactions;
  } catch (e) {
    log.error('smsService', 'Error reading SMS', e);
    throw e;
  }
}

/** Export debug data */
export async function exportSmsDebugData(): Promise<string> {
  if (Capacitor.getPlatform() === 'ios') {
    throw new Error('SMS reading is not supported on iOS due to privacy restrictions.');
  }
  const granted = await requestSmsPermissions();
  if (!granted) throw new Error('SMS permissions not granted');
  const result = await SMSReader.getMessages({});
  const messages: Array<{ body: string; date: string; address: string }> = result?.messages || [];
  const parsedMessages = await Promise.all(
    messages.map(async (msg, idx) => {
      const parsed = await parseSmsToTransaction(msg.body, msg.date, msg.address);
      return {
        index: idx + 1,
        raw: { from: msg.address, date: msg.date, body: msg.body },
        parsed: parsed
          ? {
              id: parsed.id,
              amount: parsed.amount,
              type: parsed.type,
              category: parsed.category,
              merchant: parsed.merchant,
              date: parsed.date,
            }
          : null,
        parseSuccess: parsed !== null,
      };
    })
  );
  const debugData = {
    exportDate: new Date().toISOString(),
    totalMessages: messages.length,
    messages: parsedMessages,
    summary: {
      totalParsed: parsedMessages.filter((m) => m.parseSuccess).length,
      totalFailed: parsedMessages.filter((m) => !m.parseSuccess).length,
    },
  };
  return JSON.stringify(debugData, null, 2);
}
