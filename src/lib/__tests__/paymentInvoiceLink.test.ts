import { describe, expect, it } from "vitest";
import { indexInvoices, invoiceForPayment } from "../paymentInvoiceLink";

const invoices = [
  { id: "legacy", invoice_number: "2026/09/29/0001", income_id: null, appointment_id: "m1" },
  { id: "p2", invoice_number: "2026/09/29/0002", income_id: "pay2", appointment_id: "m1" },
];
describe("payment to invoice link", () => {
  const index = indexInvoices(invoices);
  it("uses the invoice linked to the payment, not another invoice of the same meeting", () => {
    expect(invoiceForPayment(index, { id: "pay2", appointment_id: "m1" })?.id).toBe("p2");
  });
  it("falls back to an unlinked legacy invoice of the meeting", () => {
    expect(invoiceForPayment(index, { id: "pay1", appointment_id: "m1" })?.id).toBe("legacy");
  });
  it("reports no invoice for a manual payment without one", () => {
    expect(invoiceForPayment(index, { id: "pay3", appointment_id: null })).toBeNull();
  });
});
