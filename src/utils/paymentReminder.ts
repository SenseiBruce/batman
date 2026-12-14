import { UpiService } from '../services/upiService';

/** Secure storage key for the user's own UPI ID. */
export const MY_UPI_ID_KEY = 'my_upi_id';

export interface PaymentReminderInput {
  /** Who owes the money. */
  name: string;
  amount: number;
  /** Your own UPI ID, to include a pay link. */
  myUpiId?: string | null;
  /** Your name, shown in the friend's UPI app. */
  myName?: string | null;
  /** What the money was for, such as the split's note. */
  note?: string | null;
}

const formatRupees = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/**
 * A friendly reminder that a friend can pay from. With your UPI ID it adds the
 * ID and a upi:// link with the amount filled in.
 */
export function buildPaymentReminder({
  name,
  amount,
  myUpiId,
  myName,
  note,
}: PaymentReminderInput): string {
  const firstName = name.trim().split(/\s+/)[0] || name.trim();
  const reason = note && note.trim() ? note.trim() : 'our split';
  const lines = [`Hi ${firstName}, a quick reminder about ${formatRupees(amount)} for ${reason}.`];

  const upiId = myUpiId?.trim();
  if (upiId && UpiService.isValidUpiId(upiId)) {
    const link = UpiService.generateUpiLink(
      amount,
      myName?.trim() || upiId,
      upiId,
      reason.slice(0, 50)
    );
    lines.push(`You can pay me on UPI at ${upiId}, or tap: ${link}`);
  }
  lines.push('Thanks!');
  return lines.join('\n');
}
