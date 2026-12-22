import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: null }) }));

import { OPEN_REQUESTS, isOpenRequest, requestsForFilter } from "@/hooks/useBookingInbox";
import { LIVE_TABLES } from "@/hooks/usePracticeLiveUpdates";
import { readFileSync } from "node:fs";

const rows = [
  { id: "1", status: "pending" as const },        // known client, waiting for approval
  { id: "2", status: "needs_linking" as const },  // new client, waiting for approval
  { id: "3", status: "confirmed" as const },
  { id: "4", status: "cancelled_therapist" as const },
  { id: "5", status: "spam" as const },
];

describe("a request sent through the public link stays visible until the practitioner decides", () => {
  it("a request from a new client (no client linked yet) is waiting, exactly like one from a known client", () => {
    expect(rows.filter(isOpenRequest).map((r) => r.id)).toEqual(["1", "2"]);
  });

  it("the inbox view opened from the Dashboard lists every waiting request", () => {
    expect(requestsForFilter(rows, OPEN_REQUESTS).map((r) => r.id)).toEqual(["1", "2"]);
  });

  it("the other inbox filters keep their meaning", () => {
    expect(requestsForFilter(rows, "all")).toHaveLength(5);
    expect(requestsForFilter(rows, null)).toHaveLength(5);
    expect(requestsForFilter(rows, "pending").map((r) => r.id)).toEqual(["1"]);
    expect(requestsForFilter(rows, "needs_linking").map((r) => r.id)).toEqual(["2"]);
    expect(requestsForFilter(rows, "confirmed").map((r) => r.id)).toEqual(["3"]);
  });

  it("Dashboard links open the waiting view, not the narrower 'pending' one", () => {
    for (const file of ["src/hooks/useNeedsAttention.ts", "src/components/dashboard/UnifiedDashboard.tsx"]) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain(`/booking-inbox?status=${OPEN_REQUESTS}`);
      expect(source).not.toContain("/booking-inbox?status=pending");
    }
  });

  it("live updates use a separate channel per table, so one refused table cannot silence booking requests", () => {
    expect(LIVE_TABLES).toContain("session_booking_requests");
    const source = readFileSync("src/hooks/usePracticeLiveUpdates.ts", "utf8");
    expect(source).toMatch(/LIVE_TABLES\.map\(\(table\) =>\s*supabase\.channel\(/);
  });
});
