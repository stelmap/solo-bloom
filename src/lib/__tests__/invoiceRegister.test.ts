import { describe, expect, it } from "vitest";
import { filterInvoiceRegister } from "../invoiceRegister";

const invoices = [
  { invoice_number: "2026/11/04/0001", client_name: "Olga", invoice_date: "2026-11-04", payment_date: "2026-10-28", appointment_id: null },
  { invoice_number: "2026/11/03/0001", client_name: "Daria", invoice_date: "2026-11-03", payment_date: "2026-11-03", appointment_id: "meeting" },
];
describe("invoice register", () => {
  it("includes payments without meetings and linked meetings in the same register", () => {
    expect(filterInvoiceRegister(invoices, "", "", "")).toEqual(invoices);
  });
  it("finds an invoice by client irrespective of case", () => {
    expect(filterInvoiceRegister(invoices, " DARIA ", "", "")).toEqual([invoices[1]]);
  });
  it("filters dates inclusively without rewriting stored invoice numbers", () => {
    expect(filterInvoiceRegister(invoices, "", "2026-11-04", "2026-11-04")).toEqual([invoices[0]]);
  });
  it("payment-date basis includes an invoice issued in November for an October payment", () => {
    expect(filterInvoiceRegister(invoices, "", "2026-10-01", "2026-10-31", "payment")).toEqual([invoices[0]]);
    expect(filterInvoiceRegister(invoices, "", "2026-10-01", "2026-10-31", "issue")).toEqual([]);
  });
});

import { invoicePaymentLines } from "../invoiceRegister";
describe("invoicePaymentLines", () => {
  it("shows a €160 payment split across invoices as an €80 covered part", () => {
    const lines = invoicePaymentLines({ currency: "EUR", income: null, invoice_payment_coverage: [{ amount: 80, income: { date: "2026-06-08", amount: 160, currency: "EUR" } }] });
    expect(lines).toEqual([{ date: "2026-06-08", amount: 160, currency: "EUR", covered: 80 }]);
  });
  it("shows the primary payment without a partial note", () => {
    expect(invoicePaymentLines({ currency: "EUR", income: { date: "2026-10-02", amount: 80, currency: "EUR" } })[0].covered).toBeNull();
  });
});

import { canGeneratePaymentInvoice } from "../paymentInvoiceLink";
describe("canGeneratePaymentInvoice", () => {
  it("allows only confirmed received payments without an invoice", () => {
    expect(canGeneratePaymentInvoice({ status: "confirmed", amount: 80 }, false)).toBe(true);
    expect(canGeneratePaymentInvoice({ status: "confirmed", amount: 80 }, true)).toBe(false);
    expect(canGeneratePaymentInvoice({ status: "pending", amount: 80 }, false)).toBe(false);
    expect(canGeneratePaymentInvoice({ status: "confirmed", amount: 0 }, false)).toBe(false);
    expect(canGeneratePaymentInvoice({ status: "confirmed", amount: 80, source: "prepayment_withdrawal" }, false)).toBe(false);
  });
});
