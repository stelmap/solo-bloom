import { describe, expect, it } from "vitest";
import { bookingNeedsApproval, confirmationLacksMeeting } from "@/lib/bookingOutcome";
import { readEmailOutcome } from "@/lib/emailOutcome";

describe("what the booking page tells the client", () => {
  it("shows a confirmed meeting only for a request stored as confirmed", () => {
    expect(bookingNeedsApproval({ status: "confirmed", requires_approval: false })).toBe(false);
  });
  it("automatic link, new person: request waits for the specialist, never 'confirmed'", () => {
    expect(bookingNeedsApproval({ status: "needs_linking", requires_approval: false })).toBe(true);
  });
  it("known client without an automatic meeting waits for approval", () => {
    expect(bookingNeedsApproval({ status: "pending", requires_approval: false })).toBe(true);
  });
  it("a missing or unreadable reply is never shown as confirmed", () => {
    expect(bookingNeedsApproval(null)).toBe(true);
    expect(bookingNeedsApproval({ requires_approval: false })).toBe(true);
  });
  it("recognises only the explicit 'no meeting' refusal", () => {
    expect(confirmationLacksMeeting({ sent: false, reason: "no_appointment" })).toBe(true);
    expect(confirmationLacksMeeting({ sent: true })).toBe(false);
    expect(confirmationLacksMeeting({ sent: false, reason: "suppressed" })).toBe(false);
    expect(confirmationLacksMeeting(null)).toBe(false);
  });
  it("the owner's inbox reports 'no meeting', not a blocked address", async () => {
    const out = await readEmailOutcome({ data: { sent: false, reason: "no_appointment" } });
    expect(out).toMatchObject({ ok: false, code: "no_meeting" });
  });
});
