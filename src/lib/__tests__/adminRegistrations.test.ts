import { describe, expect, it } from "vitest";
import {
  filterRegistrations, isEndingSoon, registrationCounts, registrationStatus, sortNewestFirst, trialDaysLeft,
  type RegistrationRow,
} from "@/lib/adminRegistrations";

const NOW = Date.parse("2027-01-01T12:00:00Z");
const row = (p: Partial<RegistrationRow>): RegistrationRow => ({
  user_id: "u", email: "a@example.com", full_name: "Anna", registered_at: "2026-12-20T10:00:00Z",
  trial_started_at: null, trial_ends_at: null, plan_code: "expired", on_trial: false, legacy_grant: false,
  access_until: null, subscription_status: null, ...p,
});

describe("remaining trial days", () => {
  it("rounds up and never goes negative", () => {
    expect(trialDaysLeft({ trial_ends_at: "2027-01-01T13:00:00Z" }, NOW)).toBe(1);
    expect(trialDaysLeft({ trial_ends_at: "2027-01-04T12:00:00Z" }, NOW)).toBe(3);
    expect(trialDaysLeft({ trial_ends_at: "2027-01-04T12:00:01Z" }, NOW)).toBe(4);
    expect(trialDaysLeft({ trial_ends_at: "2026-12-01T00:00:00Z" }, NOW)).toBe(0);
    expect(trialDaysLeft({ trial_ends_at: null }, NOW)).toBeNull();
  });
});

describe("access status priority", () => {
  it("licence beats paid plan and trial", () => {
    expect(registrationStatus(row({ legacy_grant: true, plan_code: "pro", trial_ends_at: "2027-02-01T00:00:00Z" }))).toBe("licence");
  });
  it("paid plan beats a trial date that is still in the future", () => {
    expect(registrationStatus(row({ plan_code: "solo", trial_ends_at: "2027-01-10T00:00:00Z" }))).toBe("paid");
  });
  it("tells active, ended and missing trials apart", () => {
    expect(registrationStatus(row({ plan_code: "trial", on_trial: true, trial_ends_at: "2027-01-10T00:00:00Z" }))).toBe("trial_active");
    expect(registrationStatus(row({ trial_ends_at: "2026-12-10T00:00:00Z" }))).toBe("trial_ended");
    expect(registrationStatus(row({}))).toBe("no_trial");
    expect(registrationStatus(row({ plan_code: "free" }))).toBe("no_trial");
  });
});

describe("filters, search and order", () => {
  const rows = [
    row({ user_id: "1", email: "soon@example.com", full_name: "Soon", plan_code: "trial", on_trial: true, trial_ends_at: "2027-01-03T00:00:00Z", registered_at: "2026-12-20T00:00:00Z" }),
    row({ user_id: "2", email: "later@example.com", full_name: "Later", plan_code: "trial", on_trial: true, trial_ends_at: "2027-01-12T00:00:00Z", registered_at: "2026-12-29T00:00:00Z" }),
    row({ user_id: "3", email: "paid@example.com", full_name: "Оксана", plan_code: "pro", trial_ends_at: "2027-01-02T00:00:00Z", registered_at: "2026-12-25T00:00:00Z" }),
    row({ user_id: "4", email: "old@example.com", full_name: null, registered_at: "2026-03-01T00:00:00Z" }),
  ];
  it("ending soon means an active trial with 3 days or fewer", () => {
    expect(isEndingSoon(rows[0], NOW)).toBe(true);
    expect(isEndingSoon(rows[1], NOW)).toBe(false);
    expect(isEndingSoon(rows[2], NOW)).toBe(false); // paid, even though the trial date is near
    expect(filterRegistrations(rows, { search: "", filter: "ending_soon" }, NOW).map((r) => r.user_id)).toEqual(["1"]);
  });
  it("active filter keeps every running trial", () => {
    expect(filterRegistrations(rows, { search: "", filter: "trial_active" }, NOW).map((r) => r.user_id)).toEqual(["1", "2"]);
  });
  it("searches name and email, including accounts without a subscription", () => {
    expect(filterRegistrations(rows, { search: " OLD@ ", filter: "all" }, NOW).map((r) => r.user_id)).toEqual(["4"]);
    expect(filterRegistrations(rows, { search: "оксана", filter: "all" }, NOW).map((r) => r.user_id)).toEqual(["3"]);
  });
  it("orders newest registration first", () => {
    expect(sortNewestFirst(rows).map((r) => r.user_id)).toEqual(["2", "3", "1", "4"]);
  });
  it("counts each account once by status", () => {
    expect(registrationCounts(rows, NOW)).toEqual({ total: 4, trial_active: 2, ending_soon: 1, trial_ended: 0, no_trial: 1, paid_or_licence: 1 });
  });
});
