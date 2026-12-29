import { describe, it, expect } from "vitest";
import { receiptRemovalKind } from "./sessionReceiptRemoval";

const f = (o = {}) => ({ amount: 150, allocated: 150, otherMeetings: 0, openingDebtPaid: 0, legacy: false, ...o });

describe("remove or detach a payment recorded for a meeting", () => {
  it("a payment wholly for this meeting is deleted", () => {
    expect(receiptRemovalKind(f())).toBe("delete");
    expect(receiptRemovalKind(f({ amount: 100, allocated: 100 }))).toBe("delete");
  });
  it("a payment that also pays another meeting is only detached", () => {
    expect(receiptRemovalKind(f({ amount: 300, allocated: 150, otherMeetings: 1 }))).toBe("detach");
  });
  it("a payment holding prepayment is only detached", () => {
    expect(receiptRemovalKind(f({ amount: 600, allocated: 150 }))).toBe("detach");
  });
  it("a payment that settled an opening debt is only detached", () => {
    expect(receiptRemovalKind(f({ openingDebtPaid: 20 }))).toBe("detach");
  });
  it("an old directly tied payment is deleted", () => {
    expect(receiptRemovalKind(f({ legacy: true, allocated: 150 }))).toBe("delete");
  });
});
