import { describe, it, expect } from "vitest";
import { SOURCE_SUGGESTIONS, findExistingSource, normalizeSourceName, sourceChangeLoss, sourceOptions, suggestionName } from "@/lib/sourceSuggestions";

const own = (id: string, name: string, is_active = true) => ({ id, name, is_active });

describe("FIN-UX-01 D5 source suggestions on the one practice dictionary", () => {
  it("offers the approved standard list, including Telegram, WhatsApp and Viber", () => {
    const names = sourceOptions([], "en").map((o) => o.name);
    for (const n of ["Client referral", "Colleague referral", "Google / search", "Instagram", "Facebook", "Telegram", "WhatsApp", "Viber", "TikTok", "My website", "Solo .Bizz", "Psychology platform", "Other"]) expect(names).toContain(n);
    expect(names.length).toBe(SOURCE_SUGGESTIONS.length);
  });
  it("never shows a suggestion next to the practice's own entry with the same name, in any language or spelling", () => {
    const o = sourceOptions([own("1", "telegram"), own("2", "Порадив клієнт"), own("3", "Solo.Bizz")], "en");
    expect(o.filter((x) => normalizeSourceName(x.name) === "telegram").length).toBe(1);
    expect(o.some((x) => x.kind === "suggestion" && x.key === "clientReferral")).toBe(false);
    expect(o.some((x) => x.kind === "suggestion" && x.key === "solobizz")).toBe(false);
    expect(o.length).toBe(3 + SOURCE_SUGGESTIONS.length - 3);
  });
  it("a typed custom name reuses the existing entry instead of creating a duplicate", () => {
    const list = [own("1", "Conference 2026")];
    expect(findExistingSource(list, "  conference   2026 ")?.id).toBe("1");
    expect(findExistingSource(list, "Podcast")).toBeUndefined();
    expect(findExistingSource(list, "   ")).toBeUndefined();
  });
  it("an inactive entry is hidden unless it is the selected one, and still blocks a duplicate suggestion", () => {
    const list = [own("1", "Viber", false)];
    expect(sourceOptions(list, "en").some((x) => normalizeSourceName(x.name) === "viber")).toBe(false);
    expect(sourceOptions(list, "en", "1").filter((x) => normalizeSourceName(x.name) === "viber").length).toBe(1);
  });
  it("names are localized, brands are not", () => {
    const s = (k: string) => SOURCE_SUGGESTIONS.find((x) => x.key === k)!;
    expect(suggestionName(s("clientReferral"), "uk")).toBe("Порадив клієнт");
    expect(suggestionName(s("whatsapp"), "uk")).toBe("WhatsApp");
  });
  it("an explicit source change names what will be cleared; an unchanged source clears nothing", () => {
    const prev = { source_id: "a", campaign_id: "c", referred_by_client_id: null, referred_by_name: "Friend" };
    expect(sourceChangeLoss(prev, "b")).toEqual({ campaign: true, referral: true });
    expect(sourceChangeLoss(prev, "a")).toEqual({ campaign: false, referral: false });
    expect(sourceChangeLoss({ source_id: "a", campaign_id: null }, null)).toEqual({ campaign: false, referral: false });
  });
});
