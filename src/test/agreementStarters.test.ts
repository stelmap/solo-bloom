import { describe, expect, it } from "vitest";
import {
  DOCUMENT_LANGUAGES, STARTER_KEYS, documentLanguageOf, findStarterTemplate, hasSessionBlock, isTitleLocked,
  markersBlockingLink, openOrCreateStarter, starterBody, starterContent, starterControls, starterIdentity,
  templateIdentity, unfinishedMarkers, type DocumentLanguage, type StarterKey,
} from "@/lib/agreementStarters";
import { STARTER_TEMPLATE_CONTENT, STARTER_TEMPLATE_CONTROLS } from "@/lib/agreementStarterTemplate";
import { signedLabelsFor, type SignedPdfLabels } from "@/lib/signedAgreementPdf";
import { AGREEMENT_CATALOG_TEXT } from "@/i18n/agreementCatalogText";
import { preVerificationTitle, snapshotLanguage } from "../../supabase/functions/_shared/agreement-language";
import { createFakeDb } from "./fakeDb";

// AGR-06: three starter documents in Ukrainian and Polish, identified by kind + language.
const ALL: Array<[StarterKey, DocumentLanguage]> = STARTER_KEYS.flatMap((k) => DOCUMENT_LANGUAGES.map((l) => [k, l] as [StarterKey, DocumentLanguage]));
const text = (k: StarterKey, l: DocumentLanguage) => {
  const c = starterContent(k, l);
  return [c.title, ...c.sections.flatMap((s: any) => [s.heading, s.body]), ...starterControls(k, l).map((x: any) => x.label)].join("\n");
};
const OWNER = "owner-1";
const legacySeed = () => ({
  agreement_templates: [
    { id: "legacy", user_id: OWNER, name: "Моя угода (перейменовано)", language: "uk", is_system_starter: true, created_at: "2026-05-01T10:00:00Z" },
    { id: "custom", user_id: OWNER, name: "Інформована згода на отримання психологічних послуг", language: "uk", is_system_starter: false, created_at: "2026-04-01T10:00:00Z" },
    { id: "other-owner", user_id: "owner-2", name: "x", language: "uk", is_system_starter: true, created_at: "2026-03-01T10:00:00Z" },
  ],
  agreement_template_versions: [
    { id: "legacy-v1", template_id: "legacy", user_id: OWNER, version_number: 1, status: "archived", content: STARTER_TEMPLATE_CONTENT, controls: STARTER_TEMPLATE_CONTROLS },
    { id: "legacy-v2", template_id: "legacy", user_id: OWNER, version_number: 2, status: "active", content: { ...STARTER_TEMPLATE_CONTENT, title: "Змінений текст" }, controls: STARTER_TEMPLATE_CONTROLS },
    { id: "custom-v1", template_id: "custom", user_id: OWNER, version_number: 1, status: "active", content: STARTER_TEMPLATE_CONTENT, controls: [] },
    { id: "other-v1", template_id: "other-owner", user_id: "owner-2", version_number: 1, status: "draft", content: starterContent("safety_plan", "pl"), controls: [] },
  ],
});

describe("six starter documents", () => {
  it.each(ALL)("%s / %s is a complete, marked, editable document", (k, l) => {
    const c = starterContent(k, l);
    expect(starterIdentity(c)).toEqual({ starterKey: k, documentLanguage: l });
    expect(documentLanguageOf(c)).toBe(l);
    expect(c.title.trim()).not.toBe("");
    expect(c.sections.length).toBeGreaterThanOrEqual(8);
    c.sections.forEach((s: any) => { expect(s.id).toBeTruthy(); expect(s.heading.trim()).not.toBe(""); expect(s.body.trim().length).toBeGreaterThan(20); });
    const controls = starterControls(k, l);
    expect(controls.some((x: any) => x.type === "required_checkbox" || x.type === "typed_acknowledgement")).toBe(true);
    controls.forEach((x: any) => expect(["required_checkbox", "optional_checkbox", "typed_acknowledgement"]).toContain(x.type));
    // functional tokens are kept as they are
    const all = text(k, l);
    expect(all).toContain("{{client.first_name}}");
    expect(all).toContain("{{therapist.full_name}}");
    expect(all).toContain("{{document.signed_at}}");
    expect(all.match(/\{\{[^}]*\}\}/g)!.every((tok) => /^\{\{(client\.(first_name|last_name|email)|therapist\.(full_name|email|phone|address|registration)|document\.signed_at)\}\}$/.test(tok))).toBe(true);
    // a fresh copy each time: editing one draft never changes the catalogue
    c.sections[0].body = "changed";
    expect(starterContent(k, l).sections[0].body).not.toBe("changed");
  });

  it("writes each document in its own language", () => {
    for (const k of STARTER_KEYS) {
      expect(text(k, "pl")).not.toMatch(/[а-яіїєґ]/i);
      expect(text(k, "pl")).toMatch(/[ąęłńśźż]/);
      expect(text(k, "uk")).toMatch(/[іїє]/);
      expect(text(k, "uk").replace(/\{\{[^}]*\}\}/g, "")).not.toMatch(/[ąęłńśźż]/);
      expect(text(k, "pl")).not.toContain("ВКАЖІТЬ");
      expect(text(k, "uk")).not.toContain("UZUPEŁNIJ");
    }
    expect(starterBody("informed_consent", "pl").name).toBe("Świadoma zgoda na korzystanie z usług psychologicznych");
    expect(starterBody("personal_data", "uk").name).toBe("Обробка персональних даних");
    expect(starterBody("personal_data", "pl").name).toBe("Przetwarzanie danych osobowych");
    expect(starterBody("safety_plan", "uk").name).toBe("План безпеки у кризовій ситуації");
    expect(starterBody("safety_plan", "pl").name).toBe("Plan bezpieczeństwa w sytuacji kryzysowej");
  });

  it("keeps the current Ukrainian informed consent unchanged", () => {
    const c = starterContent("informed_consent", "uk");
    expect(c.title).toBe(STARTER_TEMPLATE_CONTENT.title);
    expect(c.sections).toEqual(STARTER_TEMPLATE_CONTENT.sections);
    expect(c.sessionFormats).toEqual(STARTER_TEMPLATE_CONTENT.sessionFormats);
    expect(starterControls("informed_consent", "uk")).toEqual(STARTER_TEMPLATE_CONTROLS);
  });

  it("new documents carry no prices, currencies or session/cycle blocks", () => {
    const fresh = ALL.filter(([k, l]) => !(k === "informed_consent" && l === "uk"));
    for (const [k, l] of fresh) {
      const c = starterContent(k, l);
      expect(c.sessionFormats).toEqual([]);
      expect(c.cycleMode).toBe("hidden");
      expect(c.cycleLength).toBe("");
      expect(c.frequency).toBe("");
      expect(text(k, l)).not.toMatch(/\b(UAH|PLN|EUR|USD|zł|грн|€|\$)/);
      expect(text(k, l).replace(/\[\[[\s\S]*?\]\]/g, "").replace(/^\s*(\d+\.|•)/gm, "")).not.toMatch(/\d+\s?%/);
    }
    expect(hasSessionBlock(starterContent("informed_consent", "pl"))).toBe(true);
    expect(hasSessionBlock(starterContent("personal_data", "uk"))).toBe(false);
    expect(hasSessionBlock(starterContent("safety_plan", "pl"))).toBe(false);
    expect(hasSessionBlock({ title: "manual", sections: [] })).toBe(true); // manual and legacy documents keep the block
  });

  it("Polish informed consent follows the Ukrainian structure", () => {
    const uk = starterContent("informed_consent", "uk").sections.map((s: any) => s.id);
    expect(starterContent("informed_consent", "pl").sections.map((s: any) => s.id)).toEqual(uk);
    expect(starterControls("informed_consent", "pl").map((x: any) => [x.id, x.type])).toEqual(STARTER_TEMPLATE_CONTROLS.map((x) => [x.id, x.type]));
    const pl = text("informed_consent", "pl");
    for (const needle of ["dobrowoln", "wycofać", "Poufność", "superwizji", "online", "Płatności", "Podpisy stron"]) expect(pl).toContain(needle);
  });
});

describe("personal data notice: acknowledgement is not consent", () => {
  it.each(DOCUMENT_LANGUAGES)("%s: receipt is required, the one consent is a separate optional box that starts off", (l) => {
    const controls = starterControls("personal_data", l);
    expect(controls.map((x: any) => [x.id, x.type, x.required])).toEqual([
      ["receipt", "required_checkbox", true],
      ["email-reminders-consent", "optional_checkbox", false],
    ]);
    expect(controls.some((x: any) => x.type === "typed_acknowledgement")).toBe(false);
    const ids = starterContent("personal_data", l).sections.map((s: any) => s.id);
    expect(ids).toEqual(["intro", "controller", "purposes", "health", "recipients", "transfers", "retention", "rights", "provision", "automation", "optional-consent", "signature"]);
  });

  it("says so in both languages and assumes no jurisdiction", () => {
    const uk = text("personal_data", "uk"); const pl = text("personal_data", "pl");
    expect(uk).toContain("Це лише підтвердження отримання, а не згода");
    expect(uk).toContain("Підпис під цим документом сам по собі згодою не є");
    expect(uk).toContain("Відмова від неї не впливає на доступ до послуг");
    expect(uk).toContain("Відкликання не впливає на законність обробки, здійсненої до нього");
    expect(uk).toContain("Нагадування не містять відомостей про здоров'я");
    expect(pl).toContain("To wyłącznie potwierdzenie otrzymania, a nie zgoda");
    expect(pl).toContain("Sam podpis pod tym dokumentem nie oznacza zgody");
    expect(pl).toContain("Jej brak nie wpływa na dostęp do usług");
    expect(pl).toContain("nie wpływa na zgodność z prawem przetwarzania dokonanego przed jej wycofaniem");
    for (const t of [uk, pl]) {
      expect(t).not.toMatch(/GDPR|RODO|ЄС|\bUE\b|Україн|Polsk|UODO|art\.|ст\./);
      expect(t).not.toMatch(/відповідає вимогам|zgodn[ya] z przepisami|гарантуємо/i);
      // every purpose has its own legal basis to fill in, plus a separate one for health data
      expect((t.match(/\[\[(ВКАЖІТЬ|UZUPEŁNIJ): (підстава для цієї мети|podstawa dla tego celu)/g) ?? []).length).toBe(4);
      expect(t).toMatch(/\[\[(ВКАЖІТЬ|UZUPEŁNIJ): (окрема правова підстава|odrębna podstawa prawna)/);
    }
  });
});

describe("crisis safety plan", () => {
  it.each(DOCUMENT_LANGUAGES)("%s: immediate danger first, a collaborative plan, participation only", (l) => {
    const c = starterContent("safety_plan", l);
    expect(c.sections.map((s: any) => s.id)).toEqual(["urgent", "about", "warning-signs", "coping", "distraction", "trusted-contacts", "professionals", "environment", "copy-sharing", "review", "signature"]);
    expect(starterControls("safety_plan", l).map((x: any) => [x.id, x.type])).toEqual([["participation", "required_checkbox"]]);
    // nothing personal in the reusable starter: every client field is an editable marker
    for (const id of ["warning-signs", "coping", "distraction", "trusted-contacts", "professionals", "environment", "copy-sharing", "review"]) {
      expect(unfinishedMarkers({ sections: [c.sections.find((s: any) => s.id === id)] }).length).toBeGreaterThan(0);
    }
    expect(text("safety_plan", l)).not.toMatch(/\+?\d[\d\s-]{5,}/); // no phone numbers
    expect(isTitleLocked(c)).toBe(true);
    expect(preVerificationTitle(c)).toBe("");
  });

  it("uses the agreed wording and makes no promise, waiver or condition", () => {
    const uk = text("safety_plan", "uk"); const pl = text("safety_plan", "pl");
    expect(uk).toContain("Одразу зателефонуйте до місцевої служби екстреної допомоги");
    expect(uk).toContain("Попросіть людину, з якою вам безпечно, побути поруч");
    expect(uk).toContain("Не чекайте на відповідь терапевта");
    expect(uk).toContain("План не є договором, обіцянкою чи умовою нашої роботи");
    expect(uk).toContain("Це не обіцянка і не зобов'язання");
    expect(pl).toContain("Od razu zadzwoń do lokalnych służb ratunkowych");
    expect(pl).toContain("Nie czekaj na odpowiedź terapeuty");
    expect(pl).toContain("Plan nie jest umową, obietnicą ani warunkiem naszej pracy");
    expect(uk).not.toMatch(/обіцяю|зобов'язуюсь|відмовляюся від/i);
    expect(pl).not.toMatch(/obiecuję|zobowiązuję się|zrzekam/i);
    // neutral title: no crisis or self-harm wording before verification
    expect(starterContent("safety_plan", "uk").title).toBe("План безпеки");
    expect(starterContent("safety_plan", "pl").title).toBe("Plan bezpieczeństwa");
  });
});

describe("identity of saved templates", () => {
  const seed = legacySeed();
  it("recognises the Ukrainian starter loaded before the mark existed, even renamed", () => {
    const found = findStarterTemplate(seed.agreement_templates.filter((t) => t.user_id === OWNER), seed.agreement_template_versions, "informed_consent", "uk");
    expect(found?.id).toBe("legacy");
    expect(templateIdentity(seed.agreement_templates[0], seed.agreement_template_versions)).toEqual({ starterKey: "informed_consent", documentLanguage: "uk" });
  });
  it("never takes a custom template for a starter, whatever its name or content", () => {
    expect(templateIdentity(seed.agreement_templates[1], seed.agreement_template_versions)).toBeNull();
    const marked = [{ id: "c-v", template_id: "custom", version_number: 2, content: starterContent("personal_data", "pl") }];
    expect(templateIdentity(seed.agreement_templates[1], marked)).toBeNull();
    expect(findStarterTemplate([seed.agreement_templates[1]], marked, "personal_data", "pl")).toBeNull();
  });
  it("does not rely on the editable title or name", () => {
    const tpl = { id: "t", is_system_starter: true, created_at: "2026-12-01T00:00:00Z" };
    const v = [{ id: "v", template_id: "t", version_number: 3, content: { ...starterContent("safety_plan", "pl"), title: "Zupełnie inny tytuł" } }];
    expect(templateIdentity(tpl, v)).toEqual({ starterKey: "safety_plan", documentLanguage: "pl" });
    expect(findStarterTemplate([tpl], v, "safety_plan", "uk")).toBeNull();
    expect(findStarterTemplate([tpl], v, "informed_consent", "uk")).toBeNull();
  });
  it("ignores broken marks", () => {
    expect(starterIdentity({ starterKey: "safety_plan", documentLanguage: "en" })).toBeNull();
    expect(starterIdentity({ starterKey: "other", documentLanguage: "pl" })).toBeNull();
    expect(starterIdentity(null)).toBeNull();
    expect(documentLanguageOf({ title: "legacy" })).toBeNull();
  });
});

describe("open or create", () => {
  it("adds all six side by side, each as its own editable v1 draft", async () => {
    const db = createFakeDb();
    for (const [k, l] of ALL) {
      const r = await openOrCreateStarter(db, OWNER, k, l);
      expect(r.created).toBe(true);
    }
    expect(db.rows("agreement_templates")).toHaveLength(6);
    expect(db.rows("agreement_template_versions")).toHaveLength(6);
    for (const [k, l] of ALL) {
      const tpl = findStarterTemplate(db.rows("agreement_templates") as any, db.rows("agreement_template_versions") as any, k, l)!;
      expect(tpl).toMatchObject({ user_id: OWNER, language: l, is_system_starter: true, name: starterBody(k, l).name });
      const v = db.rows("agreement_template_versions").find((x) => x.template_id === tpl.id)!;
      expect(v).toMatchObject({ version_number: 1, status: "draft", user_id: OWNER });
      expect(starterIdentity(v.content)).toEqual({ starterKey: k, documentLanguage: l });
    }
  });

  it("a repeat opens the saved template's latest version and writes nothing", async () => {
    const db = createFakeDb();
    const first = await openOrCreateStarter(db, OWNER, "personal_data", "pl");
    const tplId = first.templateId;
    // the owner edited it and made a second version
    db.rows("agreement_template_versions")[0].content.title = "Mój tekst";
    db.rows("agreement_template_versions").push({ id: "v2", template_id: tplId, user_id: OWNER, version_number: 2, status: "draft", content: { ...starterContent("personal_data", "pl"), title: "Wersja 2" }, controls: [] });
    db.rows("agreement_templates")[0].name = "Zmieniona nazwa";
    const writesBefore = db.writes.length;
    const again = await openOrCreateStarter(db, OWNER, "personal_data", "pl");
    expect(again).toEqual({ templateId: tplId, versionId: "v2", created: false });
    expect(db.writes.length).toBe(writesBefore);
    expect(db.rows("agreement_template_versions")[0].content.title).toBe("Mój tekst");
  });

  it("a double click adds one template", async () => {
    const db = createFakeDb();
    const [a, b, c] = await Promise.all([
      openOrCreateStarter(db, OWNER, "safety_plan", "uk"),
      openOrCreateStarter(db, OWNER, "safety_plan", "uk"),
      openOrCreateStarter(db, OWNER, "safety_plan", "uk"),
    ]);
    expect(a).toEqual(b); expect(b).toEqual(c);
    expect(db.rows("agreement_templates")).toHaveLength(1);
    expect(db.rows("agreement_template_versions")).toHaveLength(1);
  });

  it("leaves nothing behind when the version cannot be saved, and the next try succeeds", async () => {
    const db = createFakeDb();
    db.failNext("agreement_template_versions", "insert");
    await expect(openOrCreateStarter(db, OWNER, "informed_consent", "pl")).rejects.toMatchObject({ message: expect.stringContaining("failed") });
    expect(db.rows("agreement_templates")).toHaveLength(0);
    expect(db.rows("agreement_template_versions")).toHaveLength(0);
    const retry = await openOrCreateStarter(db, OWNER, "informed_consent", "pl");
    expect(retry.created).toBe(true);
    expect(db.rows("agreement_templates")).toHaveLength(1);
  });

  it("reports a failed template save without creating anything", async () => {
    const db = createFakeDb();
    db.failNext("agreement_templates", "insert");
    await expect(openOrCreateStarter(db, OWNER, "informed_consent", "pl")).rejects.toBeTruthy();
    expect(db.rows("agreement_templates")).toHaveLength(0);
  });

  it("the legacy Ukrainian starter is reopened, not duplicated or overwritten; other starters do not hide behind it", async () => {
    const db = createFakeDb(legacySeed());
    const before = JSON.stringify(db.tables);
    const uk = await openOrCreateStarter(db, OWNER, "informed_consent", "uk");
    expect(uk).toEqual({ templateId: "legacy", versionId: "legacy-v2", created: false });
    expect(JSON.stringify(db.tables)).toBe(before);
    // the old global "is there any system starter" check would have opened the legacy one here
    const pl = await openOrCreateStarter(db, OWNER, "informed_consent", "pl");
    expect(pl.created).toBe(true);
    const plan = await openOrCreateStarter(db, OWNER, "safety_plan", "pl");
    expect(plan.created).toBe(true); // another owner's Polish plan is not ours
    expect(db.rows("agreement_templates").filter((t) => t.user_id === OWNER && t.is_system_starter)).toHaveLength(3);
    expect(db.rows("agreement_template_versions").find((v) => v.id === "legacy-v2")!.content.title).toBe("Змінений текст");
  });

  it("when another tab added the same starter meanwhile, the older one is kept", async () => {
    const db = createFakeDb();
    const realFrom = db.from;
    let injected = false;
    (db as any).from = (table: string) => {
      const q = realFrom(table);
      if (table === "agreement_templates" && !injected) {
        const insert = q.insert;
        q.insert = (p: any) => {
          injected = true;
          db.rows("agreement_templates").push({ id: "other-tab", user_id: OWNER, language: "pl", is_system_starter: true, created_at: "2026-12-17T15:00:00Z" });
          db.rows("agreement_template_versions").push({ id: "other-tab-v1", template_id: "other-tab", user_id: OWNER, version_number: 1, status: "draft", content: starterContent("personal_data", "pl"), controls: [] });
          return insert(p);
        };
      }
      return q;
    };
    const r = await openOrCreateStarter(db, OWNER, "personal_data", "pl");
    expect(r).toEqual({ templateId: "other-tab", versionId: "other-tab-v1", created: false });
    expect(db.rows("agreement_templates").map((t) => t.id)).toEqual(["other-tab"]);
    expect(db.rows("agreement_template_versions").map((v) => v.id)).toEqual(["other-tab-v1"]);
  });
});

describe("unfinished fields", () => {
  it("finds markers in title, headings, bodies and control labels", () => {
    expect(unfinishedMarkers({ title: "[[a]]", sections: [{ heading: "h [[b]]", body: "x [[c]] y [[d\nd]]" }] }, [{ label: "[[e]]" }])).toHaveLength(5);
    expect(unfinishedMarkers({ title: "t", sections: [{ heading: "h", body: "[one bracket] {{client.first_name}}" }] })).toEqual([]);
  });
  it("blocks a link only for catalogue documents", () => {
    const plan = starterContent("safety_plan", "uk");
    expect(markersBlockingLink(plan, starterControls("safety_plan", "uk")).length).toBeGreaterThan(10);
    const filled = { ...plan, sections: plan.sections.map((s: any) => ({ ...s, body: s.body.replace(/\[\[[\s\S]*?\]\]/g, "заповнено") })) };
    expect(markersBlockingLink(filled, starterControls("safety_plan", "uk"))).toEqual([]);
    // an older or hand-written document that happens to contain [[…]] is left alone
    expect(markersBlockingLink({ title: "Стара угода", sections: [{ heading: "h", body: "[[щось]]" }] })).toEqual([]);
    // the current Ukrainian consent has no markers, so nothing changes for it
    expect(markersBlockingLink(starterContent("informed_consent", "uk"), starterControls("informed_consent", "uk"))).toEqual([]);
  });
});

describe("document language on the signed copy", () => {
  const ui: SignedPdfLabels = { acknowledgements: "Acknowledgements", signature: "Signed by", signedAt: "Signed at", client: "Client", therapist: "Therapist", language: "Language", documentId: "ID", version: "Version", evidenceHash: "Hash", sessionFormats: "Formats" };
  it("uses the snapshot language when present and the caller's labels for legacy documents", () => {
    expect(signedLabelsFor({ documentLanguage: "pl" }, ui)).toMatchObject({ acknowledgements: "Potwierdzenia klienta", signedAt: "Data podpisania", client: "Klient" });
    expect(signedLabelsFor({ documentLanguage: "uk" }, ui)).toMatchObject({ acknowledgements: "Підтвердження клієнта", client: "Клієнт" });
    expect(signedLabelsFor({ documentLanguage: null }, ui)).toBe(ui);
    expect(signedLabelsFor({}, ui)).toBe(ui);
  });
  it("server helpers: snapshot language wins over the client's communication language, legacy falls back", () => {
    expect(snapshotLanguage(starterContent("personal_data", "pl"), "en")).toBe("pl");
    expect(snapshotLanguage(starterContent("safety_plan", "uk"), "fr")).toBe("uk");
    expect(snapshotLanguage({ title: "legacy" }, "fr")).toBe("fr");
    expect(snapshotLanguage({ documentLanguage: "xx" }, "")).toBe("en");
    expect(preVerificationTitle({ title: "Угода" })).toBe("Угода");
    expect(preVerificationTitle(starterContent("personal_data", "uk"))).toBe("Обробка персональних даних");
  });
});

describe("catalogue interface texts", () => {
  it("has every text in all six interface languages", () => {
    const keys = Object.keys(AGREEMENT_CATALOG_TEXT.uk).sort();
    for (const lang of ["uk", "en", "ru", "pl", "fr", "de"] as const) {
      const t = AGREEMENT_CATALOG_TEXT[lang];
      expect(Object.keys(t).sort()).toEqual(keys);
      expect(Object.keys(t.kinds).sort()).toEqual([...STARTER_KEYS].sort());
      expect(t.blockedDesc(3, "X")).toContain("3");
      expect(t.blockedDesc(3, "X")).toContain("X");
    }
    expect(AGREEMENT_CATALOG_TEXT.uk.title).toBe("Обрати шаблон");
  });
});

describe("details from the system in a client's draft", () => {
  it("fills what the system has and leaves an editable field for what it lacks; the template is untouched", async () => {
    const { prefillAgreement, registrationLine } = await import("@/lib/agreementPrefill");
    const tpl = starterContent("personal_data", "uk");
    const before = JSON.stringify(tpl);
    const { content } = prefillAgreement(tpl, starterControls("personal_data", "uk"), {
      therapistEmail: "specialist@example.test", therapistPhone: "", therapistAddress: "Synthetic St 1",
      therapistRegistration: registrationLine("Synthetic Practice", "ID-000"),
    });
    const body = content.sections.find((s: any) => s.id === "controller").body;
    expect(body).toContain("Форма діяльності та реєстраційні дані: Synthetic Practice, ID-000");
    expect(body).toContain("Адреса: Synthetic St 1");
    expect(body).toContain("specialist@example.test, [[ВКАЖІТЬ: телефон спеціаліста]]");
    expect(body).toContain("{{therapist.full_name}}"); // filled when the client opens the document, as before
    expect(JSON.stringify(content)).toContain("{{client.email}}");
    expect(starterIdentity(content)).toEqual({ starterKey: "personal_data", documentLanguage: "uk" });
    expect(JSON.stringify(tpl)).toBe(before);
    const pl = prefillAgreement(starterContent("safety_plan", "pl"), [], { therapistPhone: "000 000 000" }).content;
    expect(pl.sections.find((s: any) => s.id === "professionals").body).toContain("{{therapist.full_name}}, 000 000 000, [[UZUPEŁNIJ: godziny");
    // a hand-written template gets a blank, not a marker
    expect(prefillAgreement({ sections: [{ id: "a", heading: "", body: "Тел.: {{therapist.phone}}" }] }, [], {}).content.sections[0].body).toBe("Тел.: _________");
  });
});
