import { describe, expect, it } from "vitest";
import { bookingFigures } from "@/lib/publicPageStats";
import { originFromParam, trackingBlock } from "@/lib/publicPageTracking";
import { fx, FX_LANGS } from "@/i18n/finUxText";

describe("FIN-UX-03 public page", () => {
  const req = (id: string, status: string, client_id: string | null, created_at: string, origin: string | null = null) => ({ id, status, client_id, appointment_id: client_id ? `a${id}` : null, created_at, origin });
  it("counts meetings and unique clients apart; new = the client card did not exist before the request", () => {
    const rows = [
      req("1", "confirmed", "new", "2026-12-02T10:00:00Z", "profile"), req("2", "confirmed", "new", "2026-12-09T10:00:00Z", "direct"),
      req("3", "confirmed", "old", "2026-12-03T10:00:00Z", "direct"), req("4", "pending", null, "2026-12-04T10:00:00Z"),
      req("5", "needs_linking", null, "2026-12-05T10:00:00Z"), req("6", "cancelled_therapist", "old", "2026-12-06T10:00:00Z"),
    ];
    const created = new Map([["new", "2026-12-02T11:00:00Z"], ["old", "2025-03-01T00:00:00Z"]]);
    expect(bookingFigures(rows, created)).toEqual({ requests: 6, waiting: 2, cancelled: 1, confirmedMeetings: 3, confirmedClients: 2, newClients: 1, existingClients: 1 });
    expect(bookingFigures(rows, created, "profile")).toMatchObject({ requests: 1, confirmedClients: 1 });
    expect(bookingFigures([], created)).toMatchObject({ requests: 0, confirmedClients: 0 });
  });
  it("nothing is sent before the database step, off the live site, or without analytics consent", () => {
    expect(trackingBlock({ ready: false, host: "solo-bizz.com", analyticsConsent: true })).toBe("not_ready");
    expect(trackingBlock({ ready: true, host: "localhost", analyticsConsent: true })).toBe("not_production");
    expect(trackingBlock({ ready: true, host: "id-preview--x.lovable.app", analyticsConsent: true })).toBe("not_production");
    expect(trackingBlock({ ready: true, host: "www.solo-bizz.com", analyticsConsent: false })).toBe("no_consent");
    expect(trackingBlock({ ready: true, host: "solo-bizz.com", analyticsConsent: true })).toBeNull();
    expect(originFromParam("profile")).toBe("profile"); expect(originFromParam("anything")).toBe("direct"); expect(originFromParam(null)).toBe("direct");
  });
  it("every language has the new lines, and Ukrainian says «зустріч»", () => {
    for (const l of FX_LANGS) for (const k of ["yTitle", "yLegend", "yChartHelp", "aIncome", "aExp", "aTax", "aLimits", "dynRead", "dynLimit", "occRead", "occLimit", "prRead", "prLimit", "covLeftShort", "pbNone", "pvSince"] as const) expect(fx(l, k).length).toBeGreaterThan(8);
    for (const k of ["aIncome", "aLimits", "dynR", "occX", "covPendShort"] as const) { expect(fx("uk", k).toLowerCase()).not.toMatch(/сесі/); expect(fx("en", k).toLowerCase()).not.toMatch(/session/); }
  });
});
