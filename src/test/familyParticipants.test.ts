import { describe, expect, it } from "vitest";
import {
  CLIENT_ONLY, familyErrorCode, familyKind, familyLines, isClientOnly, participantFields, participantLabel, participantNames,
  participantsFitClient, participantsOf, sameParticipants, selectableLinks, toggleParticipant,
} from "@/lib/familyParticipants";
import { generateRecurringAppointments, ruleAfterSeriesEdit } from "@/lib/recurringSeries";
import { getSessionKind } from "@/lib/calendarVisuals";
import { childGuardianText, relationText } from "@/i18n/childGuardianText";
import type { GuardianLink } from "@/lib/childGuardians";

const link = (id: string, client_id: string, guardian_id: string, name: string, relationship: any, archived = false): GuardianLink => ({
  id, client_id, guardian_id, relationship, relationship_other: null,
  is_primary: false, is_payer: false, receives_reminders: false, is_verified_representative: false,
  verified_at: null, verified_note: null, archived_at: archived ? "2026-12-01T00:00:00Z" : null, archive_reason: null,
  guardian: { id: guardian_id, full_name: name, email: null, phone: null, communication_language: null, notes: null, archived_at: null },
});
const clients = [
  { id: "sofia", name: "Софія Коваль", is_child: true },
  { id: "marko", name: "Марко Коваль", is_child: true },
  { id: "adult", name: "Олена Коваль", is_child: false },   // an adult client with the same name as the mother
];
const links = [
  link("L1", "sofia", "g-olena", "Олена Коваль", "mother"),
  link("L2", "sofia", "g-andrii", "Андрій Коваль", "father"),
  link("L3", "marko", "g-olena", "Олена Коваль", "mother"),   // same contact, sibling
  link("L4", "sofia", "g-old", "Ганна Коваль", "grandmother", true),
];
const byId = new Map(links.map((l) => [l.id, l]));
const T = childGuardianText("uk");
const rel = (l: GuardianLink) => relationText(T, l);

describe("CHILD-03 meeting participants", () => {
  it("picker lines: one per active link, a sibling-linked guardian once per child, never for adults or archived links", () => {
    const lines = familyLines(clients, links);
    expect(lines.get("sofia")!.map((f) => f.linkId)).toEqual(["L2", "L1"]);
    expect(lines.get("marko")!.map((f) => [f.linkId, f.childName])).toEqual([["L3", "Марко Коваль"]]);
    expect(lines.has("adult")).toBe(false);                        // an adult namesake is never merged into a family
    expect([...lines.values()].flat().some((f) => f.linkId === "L4")).toBe(false);
  });

  it("old rows and adults read as the client alone and write nothing extra", () => {
    expect(participantsOf({})).toEqual(CLIENT_ONLY);
    expect(participantsOf({ includes_child: false, guardian_link_ids: [] })).toEqual(CLIENT_ONLY);
    expect(participantFields(CLIENT_ONLY)).toEqual({});
    expect(participantFields({ includes_child: false, guardian_link_ids: ["L1"] })).toEqual({ includes_child: false, guardian_link_ids: ["L1"] });
    expect(participantFields(CLIENT_ONLY, true)).toEqual({ includes_child: true, guardian_link_ids: [] });
  });

  it("the last person can never be unticked", () => {
    const onlyMother = { includes_child: false, guardian_link_ids: ["L1"] };
    expect(toggleParticipant(onlyMother, "L1")).toBe(onlyMother);
    expect(toggleParticipant(CLIENT_ONLY, "child")).toBe(CLIENT_ONLY);
    const joint = toggleParticipant(CLIENT_ONLY, "L1");
    expect(joint).toEqual({ includes_child: true, guardian_link_ids: ["L1"] });
    expect(familyKind(joint)).toBe("joint");
    expect(familyKind(toggleParticipant(joint, "child"))).toBe("guardians");
    expect(isClientOnly(toggleParticipant(joint, "L1"))).toBe(true);
  });

  it("a guardian fits only their own child's meeting", () => {
    expect(participantsFitClient({ includes_child: false, guardian_link_ids: ["L1"] }, "sofia", links)).toBe(true);
    expect(participantsFitClient({ includes_child: false, guardian_link_ids: ["L1"] }, "marko", links)).toBe(false);
    expect(participantsFitClient({ includes_child: true, guardian_link_ids: ["L3"] }, "sofia", links)).toBe(false);
    expect(participantsFitClient(CLIENT_ONLY, "adult", links)).toBe(true);
  });

  it("an archived guardian is offered only where already recorded, and stays named in history", () => {
    expect(selectableLinks("sofia", links, CLIENT_ONLY).map((l) => l.id)).toEqual(["L2", "L1"]);
    const hist = { includes_child: true, guardian_link_ids: ["L4"] };
    expect(selectableLinks("sofia", links, hist).map((l) => l.id)).toContain("L4");
    expect(participantNames(hist, "Софія Коваль", byId, rel, T)).toEqual(["Софія Коваль (дитина)", "Ганна Коваль (бабуся, в архіві)"]);
  });

  it("calendar label: nothing for the child alone, relation for guardians, both for a joint meeting", () => {
    expect(participantLabel(CLIENT_ONLY, byId, rel, T)).toBe("");
    expect(participantLabel({ includes_child: false, guardian_link_ids: ["L1", "L2"] }, byId, rel, T)).toBe("мати, батько");
    expect(participantLabel({ includes_child: true, guardian_link_ids: ["L1"] }, byId, rel, T)).toBe("дитина + мати");
    expect(participantLabel({ includes_child: false, guardian_link_ids: ["gone"] }, byId, rel, T)).toBe("контакт видалено");
    expect(sameParticipants({ includes_child: true, guardian_link_ids: ["L1", "L2"] }, { includes_child: true, guardian_link_ids: ["L2", "L1"] })).toBe(true);
  });

  it("two or more people look like a pair meeting; one person stays individual; groups stay groups", () => {
    expect(getSessionKind({ includes_child: true, guardian_link_ids: ["L1"] })).toBe("pair");
    expect(getSessionKind({ includes_child: false, guardian_link_ids: ["L1", "L2"] })).toBe("pair");
    expect(getSessionKind({ includes_child: false, guardian_link_ids: ["L1"] })).toBe("individual");
    expect(getSessionKind({})).toBe("individual");
    expect(getSessionKind({ group_session_id: "g", guardian_link_ids: ["L1"] })).toBe("group");
  });

  it("a series copies its people to every meeting, one row and one price each; an adult series is unchanged", () => {
    const base = { id: "r", client_id: "sofia", service_id: "s", time: "10:00", duration_minutes: 50, price: 200, interval_weeks: 1, days_of_week: [1], start_date: "2027-01-04", end_date: "2027-01-25" };
    const fam = generateRecurringAppointments({ ...base, includes_child: false, guardian_link_ids: ["L1", "L2"] }, "owner");
    expect(fam).toHaveLength(4);
    for (const a of fam) {
      expect(a.client_id).toBe("sofia");
      expect(a.price).toBe(200);
      expect(a.includes_child).toBe(false);
      expect(a.guardian_link_ids).toEqual(["L1", "L2"]);
    }
    const adult = generateRecurringAppointments({ ...base, client_id: "adult", includes_child: true, guardian_link_ids: [] }, "owner");
    expect(adult).toHaveLength(4);
    for (const a of adult) expect("guardian_link_ids" in a || "includes_child" in a).toBe(false);
  });

  it("a series-wide edit carries the people to the rule only when they were changed", () => {
    expect(ruleAfterSeriesEdit({ days_of_week: [1] }, { price: 200 })).toEqual({ price: 200 });
    expect(ruleAfterSeriesEdit({ days_of_week: [1] }, { includes_child: true, guardian_link_ids: ["L1"] })).toEqual({ includes_child: true, guardian_link_ids: ["L1"] });
  });

  it("database refusals are recognised by code", () => {
    expect(familyErrorCode({ message: "FAMILY_PARTICIPANT_ARCHIVED" })).toBe("archived");
    expect(familyErrorCode({ message: "FAMILY_PARTICIPANT_WRONG_CASE" })).toBe("invalid");
    expect(familyErrorCode({ message: "FAMILY_PARTICIPANTS_EMPTY" })).toBe("invalid");
    expect(familyErrorCode({ message: "duplicate key" })).toBeNull();
  });
});
