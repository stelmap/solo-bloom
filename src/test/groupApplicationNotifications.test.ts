import { describe, expect, it, vi } from "vitest";
import { groupApplicationsPath, notifyOrganizerOfApplication, pendingApplicationRows, pendingApplicationsPath } from "@/lib/groupApplications";

const noWait = () => Promise.resolve();

describe("organizer notification after a public group application", () => {
  it("is requested once, with the saved application ID", async () => {
    const invoke = vi.fn().mockResolvedValue({ data: { sent: true }, error: null });
    expect(await notifyOrganizerOfApplication("app-1", "a@example.test", invoke, 3, noWait)).toBe("sent");
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith({ registrationId: "app-1", email: "a@example.test" });
  });

  it("is not requested when nothing new was saved (failed or repeated submission)", async () => {
    const invoke = vi.fn();
    expect(await notifyOrganizerOfApplication(undefined, "a@example.test", invoke, 3, noWait)).toBe("skipped");
    expect(await notifyOrganizerOfApplication(null, "a@example.test", invoke, 3, noWait)).toBe("skipped");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("retries a failed delivery or network error and never throws", async () => {
    const invoke = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ error: { context: { status: 502 } } })
      .mockResolvedValueOnce({ data: { sent: true }, error: null });
    expect(await notifyOrganizerOfApplication("app-1", "a@example.test", invoke, 3, noWait)).toBe("sent");
    expect(invoke).toHaveBeenCalledTimes(3);
    const down = vi.fn().mockRejectedValue(new Error("offline"));
    expect(await notifyOrganizerOfApplication("app-1", "a@example.test", down, 3, noWait)).toBe("failed");
    expect(down).toHaveBeenCalledTimes(3);
  });

  it("does not retry a refusal", async () => {
    const invoke = vi.fn().mockResolvedValue({ error: { context: { status: 404 } } });
    expect(await notifyOrganizerOfApplication("app-1", "a@example.test", invoke, 3, noWait)).toBe("failed");
    expect(invoke).toHaveBeenCalledTimes(1);
  });
});

describe("Dashboard pending group applications", () => {
  const g = (name: string, lifecycle_status = "active") => ({ name, lifecycle_status });
  const regs = [
    { id: "1", group_id: "g1", person_name: "A", status: "pending", submitted_at: "2026-12-10T10:00:00Z", groups: g("One") },
    { id: "2", group_id: "g2", person_name: "B", status: "pending", submitted_at: "2026-12-12T10:00:00Z", groups: g("Two") },
    { id: "3", group_id: "g1", person_name: "C", status: "waitlisted", submitted_at: "2026-12-13T10:00:00Z", groups: g("One") },
    { id: "4", group_id: "g3", person_name: "D", status: "pending", submitted_at: "2026-12-14T10:00:00Z", groups: g("Gone", "deleted") },
    { id: "2", group_id: "g2", person_name: "B", status: "pending", submitted_at: "2026-12-12T10:00:00Z", groups: g("Two") },
  ];

  it("counts each undecided application once, newest first, skipping deleted groups", () => {
    expect(pendingApplicationRows(regs).map((r) => r.id)).toEqual(["2", "1"]);
  });

  it("drops by one after an application is confirmed or rejected", () => {
    for (const status of ["confirmed", "rejected"]) {
      const after = regs.map((r) => (r.id === "1" ? { ...r, status } : r));
      expect(pendingApplicationRows(after).map((r) => r.id)).toEqual(["2"]);
    }
  });

  it("links each row to that group's applications", () => {
    expect(pendingApplicationRows(regs)[0]).toMatchObject({ groupId: "g2", groupName: "Two", person: "B" });
  });
});

describe("links from pending group applications (Dashboard and Calendar side panel)", () => {
  const row = (id: string, groupId: string) => ({ id, groupId, person: "P", groupName: "G", submittedAt: "2026-12-10T10:00:00Z" });

  it("opens the Applications tab of the application's own group", () => {
    expect(groupApplicationsPath("g1")).toBe("/groups/g1?tab=applications");
  });

  it("opens that group when all pending applications are in one group, otherwise the Groups list", () => {
    expect(pendingApplicationsPath([row("1", "g1"), row("2", "g1")])).toBe("/groups/g1?tab=applications");
    expect(pendingApplicationsPath([row("1", "g1"), row("2", "g2")])).toBe("/groups");
  });
});
