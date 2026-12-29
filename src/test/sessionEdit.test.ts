import { describe, expect, it } from "vitest";
import { clientChangeBlock, priceAfterServiceChange, recurringScopeAllowed, meetingEditCopy, clientChangeBlockText, MEETING_CARD_LANGS } from "@/lib/meetingCard";

const free = { isGroup: false, status: "scheduled", hasPayment: false, hasNotes: false };

describe("SESSION-EDIT-01: changing the client of an existing meeting", () => {
  it("allows an open individual meeting with nothing linked", () => {
    expect(clientChangeBlock(free)).toBeNull();
    expect(clientChangeBlock({ ...free, status: "confirmed" })).toBeNull();
    expect(clientChangeBlock({ ...free, status: "reminder_sent" })).toBeNull();
  });
  it("never moves payments, notes, closed meetings or group participants to another client", () => {
    expect(clientChangeBlock({ ...free, hasPayment: true })).toBe("payment");
    expect(clientChangeBlock({ ...free, hasNotes: true })).toBe("notes");
    expect(clientChangeBlock({ ...free, status: "completed" })).toBe("closed");
    expect(clientChangeBlock({ ...free, status: "cancelled" })).toBe("closed");
    expect(clientChangeBlock({ ...free, isGroup: true })).toBe("group");
  });
  it("explains every restriction in all six languages", () => {
    for (const lang of MEETING_CARD_LANGS) {
      const c = meetingEditCopy(lang);
      for (const b of ["group", "closed", "payment", "notes"] as const) expect(clientChangeBlockText(b, c).length).toBeGreaterThan(10);
      expect(c.changeClient && c.changeService && c.priceKept.includes("{amount}")).toBeTruthy();
    }
  });
});

describe("SESSION-EDIT-01: changing the service", () => {
  it("takes the new service's price by default", () => {
    expect(priceAfterServiceChange({ currentPrice: 80, servicePrice: 120, hasOverride: false, hasPayment: false })).toEqual({ price: 120, kept: false });
  });
  it("keeps a manual price or a paid meeting's price until the owner changes it", () => {
    expect(priceAfterServiceChange({ currentPrice: 50, servicePrice: 120, hasOverride: true, hasPayment: false })).toEqual({ price: 50, kept: true });
    expect(priceAfterServiceChange({ currentPrice: 80, servicePrice: 120, hasOverride: false, hasPayment: true })).toEqual({ price: 80, kept: true });
    expect(priceAfterServiceChange({ currentPrice: 80, servicePrice: null, hasOverride: false, hasPayment: false })).toEqual({ price: 80, kept: false });
  });
});

describe("SESSION-EDIT-01: repeating meetings", () => {
  it("a client change applies to this meeting only; other edits keep every scope", () => {
    expect(recurringScopeAllowed("this", true)).toBe(true);
    expect(recurringScopeAllowed("following", true)).toBe(false);
    expect(recurringScopeAllowed("all", true)).toBe(false);
    expect(recurringScopeAllowed("all", false)).toBe(true);
  });
});
