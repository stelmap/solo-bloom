import { describe, expect, it } from "vitest";
import {
  GUARDIAN_RELATIONSHIPS, NO_PERMISSIONS, ageOn, guardianInputError, guardianSummary,
  newLinkPermissions, reusableContacts, sortedActiveLinks, validDateOfBirth, type GuardianLink,
} from "@/lib/childGuardians";
import { childGuardianText, CHILD_TEXT_LANGS } from "@/i18n/childGuardianText";

const link = (o: Partial<GuardianLink> & { id: string; name: string }): GuardianLink => ({
  client_id: "c1", guardian_id: `g-${o.id}`, relationship: "other", relationship_other: null,
  ...NO_PERMISSIONS, verified_at: null, verified_note: null, archived_at: null, archive_reason: null,
  guardian: { id: `g-${o.id}`, full_name: o.name, email: null, phone: null, communication_language: null, notes: null, archived_at: null },
  ...o,
});

describe("child and guardian rules", () => {
  it("offers exactly the six approved relationships", () => {
    expect([...GUARDIAN_RELATIONSHIPS]).toEqual(["mother", "father", "grandmother", "grandfather", "guardian", "other"]);
  });

  it("never infers a permission from the relationship", () => {
    for (const r of GUARDIAN_RELATIONSHIPS) expect(newLinkPermissions(r)).toEqual(NO_PERMISSIONS);
    expect(newLinkPermissions("grandmother", { is_payer: true })).toEqual({ ...NO_PERMISSIONS, is_payer: true });
  });

  it("date of birth is optional, real and not in the future", () => {
    const today = "2026-12-28";
    expect(validDateOfBirth("", today)).toBe(true);
    expect(validDateOfBirth("2016-02-29", today)).toBe(true);
    expect(validDateOfBirth("2015-02-29", today)).toBe(false);
    expect(validDateOfBirth("2026-12-29", today)).toBe(false);
    expect(validDateOfBirth("1899-12-31", today)).toBe(false);
    expect(validDateOfBirth("28.12.2016", today)).toBe(false);
  });

  it("age counts full years only", () => {
    expect(ageOn("2016-12-28", "2026-12-28")).toBe(10);
    expect(ageOn("2016-12-29", "2026-12-28")).toBe(9);
    expect(ageOn(null, "2026-12-28")).toBeNull();
  });

  it("guardian needs a name; email is optional but must be valid", () => {
    expect(guardianInputError({ full_name: " ", email: "", phone: "" })).toBe("name");
    expect(guardianInputError({ full_name: "Олена", email: "olena@", phone: "" })).toBe("email");
    expect(guardianInputError({ full_name: "Олена", email: "", phone: "" })).toBeNull();
  });

  it("summary shows active contacts, primary first, archived never", () => {
    const links = [
      link({ id: "1", name: "Тарас", relationship: "father" }),
      link({ id: "2", name: "Олена", relationship: "mother", is_primary: true }),
      link({ id: "3", name: "Ганна", relationship: "grandmother", archived_at: "2026-12-01T00:00:00Z" }),
      link({ id: "4", name: "Яна", relationship: "guardian" }),
    ];
    expect(sortedActiveLinks(links).map((l) => l.id)).toEqual(["2", "1", "4"]);
    expect(guardianSummary(links, (l) => l.relationship)).toBe("Олена (mother), Тарас (father) +1");
    expect(guardianSummary([links[2]], (l) => l.relationship)).toBe("");
  });

  it("a sibling can reuse a contact only by explicit choice from unlinked, unarchived contacts", () => {
    const a = { id: "g-1", full_name: "Олена", email: "same@example.com", phone: null, communication_language: null, notes: null, archived_at: null };
    const b = { ...a, id: "g-9", full_name: "Олена К." }; // same email, different person: stays separate
    const arch = { ...a, id: "g-7", archived_at: "2026-01-01T00:00:00Z" };
    expect(reusableContacts([a, b, arch], [link({ id: "1", name: "Олена" })]).map((c) => c.id)).toEqual(["g-9"]);
  });

  it("all six languages have every text", () => {
    const keys = Object.keys(childGuardianText("uk")).sort();
    expect(CHILD_TEXT_LANGS).toEqual(["uk", "en", "ru", "pl", "fr", "de"]);
    for (const l of CHILD_TEXT_LANGS) {
      const t = childGuardianText(l) as any;
      expect(Object.keys(t).sort()).toEqual(keys);
      for (const r of GUARDIAN_RELATIONSHIPS) expect(t.rel[r]).toBeTruthy();
      for (const k of keys) expect(t[k] ?? "").not.toBe("");
    }
    expect(JSON.stringify(childGuardianText("uk"))).not.toMatch(/[Сс]есі/);
  });
});
