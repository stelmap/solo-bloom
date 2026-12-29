/**
 * Removing a wrongly recorded payment from the card of a meeting that is not closed.
 * "delete": the payment belongs wholly to this meeting → the existing payment deletion.
 * "detach": the payment also pays other meetings, an opening debt, or holds prepayment →
 * only its link to this meeting is removed; the payment and its other links stay.
 */
export type ReceiptRemovalKind = "delete" | "detach";

export interface ReceiptRemovalFacts {
  amount: number;
  /** Share of this payment counted for this meeting. */
  allocated: number;
  /** Links of the same payment to other meetings. */
  otherMeetings: number;
  /** Part of the payment that settled an imported opening debt. */
  openingDebtPaid: number;
  /** Old payment tied to the meeting directly, without a share row. */
  legacy: boolean;
}

export function receiptRemovalKind(r: ReceiptRemovalFacts): ReceiptRemovalKind {
  if (r.legacy) return "delete";
  const whole = Math.abs(Number(r.amount || 0) - Number(r.allocated || 0)) <= 0.001;
  return whole && r.otherMeetings === 0 && Number(r.openingDebtPaid || 0) <= 0.001 ? "delete" : "detach";
}
