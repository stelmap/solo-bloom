import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { webcrypto } from "node:crypto";
import type { ReactNode } from "react";
import { createFakeDb, type FakeDb } from "./fakeDb";

// AGR-06: the real templates page, editor, client card and client signing page with a stand-in backend.
const h = vi.hoisted(() => ({ db: null as any, lang: "uk", invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => h.db.from(table),
    functions: { invoke: (...a: any[]) => h.invoke(...a) },
    auth: { getUser: async () => ({ data: { user: { id: "owner-1" } }, error: null }) },
  },
}));
vi.mock("@/contexts/AuthContext", () => { const auth = { user: { id: "owner-1", email: "owner@example.test" } }; return { useAuth: () => auth }; });
vi.mock("@/i18n/LanguageContext", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const dict: Record<string, Record<string, string>> = {
    uk: (await import("@/i18n/locales/uk")).default as any,
    en: (await import("@/i18n/locales/en")).default as any,
  };
  const t = (k: string, p?: Record<string, string>) => Object.entries(p ?? {}).reduce((s, [a, b]) => s.replace(`{${a}}`, String(b)), dict[h.lang][k] ?? k);
  return { ...actual, useLanguage: () => ({ lang: h.lang, t, setLang: () => {} }), setViewLang: () => {}, clearViewLang: () => {} };
});
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/SeoHead", () => ({ SeoHead: () => null }));
vi.mock("@/hooks/useData", () => ({ useServices: () => ({ data: [] }) }));
vi.mock("@/hooks/useCurrency", () => ({ useCurrency: () => ({ code: "EUR" }) }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: any) => <select aria-label="select" value={value ?? ""} onChange={(e) => onValueChange?.(e.target.value)}><option value="" />{children}</select>,
  SelectTrigger: () => null, SelectValue: () => null,
  SelectContent: ({ children }: any) => <>{children}</>,
  SelectItem: ({ value, children }: any) => <option value={value}>{children}</option>,
}));

import AgreementTemplatesPage from "@/pages/AgreementTemplatesPage";
import AgreementTemplateEditorPage from "@/pages/AgreementTemplateEditorPage";
import PublicAgreementPage from "@/pages/PublicAgreementPage";
import { ClientAgreementsCard } from "@/components/ClientAgreementsCard";
import { SignedAgreementDocument } from "@/components/SignedAgreementDocument";
import { Toaster } from "@/components/ui/toaster";
import { useToast } from "@/hooks/use-toast";
import { openOrCreateStarter, starterContent, starterControls, starterIdentity } from "@/lib/agreementStarters";
import { STARTER_TEMPLATE_CONTENT, STARTER_TEMPLATE_CONTROLS } from "@/lib/agreementStarterTemplate";

const OWNER = "owner-1";
function Where() { const l = useLocation(); return <div data-testid="where">{l.pathname}</div>; }
const app = (path: string, extra?: ReactNode) => render(
  <MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/settings/agreements" element={<AgreementTemplatesPage />} />
      <Route path="/settings/agreements/version/:versionId" element={<AgreementTemplateEditorPage />} />
      <Route path="/agreement/:token" element={<PublicAgreementPage />} />
      <Route path="/client" element={<>{extra}</>} />
    </Routes>
    <Where /><Toaster />
  </MemoryRouter>,
);
const db = (): FakeDb => h.db;
const legacy = () => ({
  profiles: [{ id: "p1", user_id: OWNER, full_name: "Synthetic Specialist", business_name: "", phone: "000 111 222", public_email: null, business_address: null, business_id: null }],
  clients: [{ id: "client-1", communication_language: "en" }],
  agreement_templates: [
    { id: "legacy", user_id: OWNER, name: "Перейменована угода", description: null, language: "uk", is_system_starter: true, created_at: "2026-05-01T10:00:00Z" },
    { id: "custom", user_id: OWNER, name: "Власний шаблон", description: null, language: "uk", is_system_starter: false, created_at: "2026-04-01T10:00:00Z" },
  ],
  agreement_template_versions: [
    { id: "legacy-v1", template_id: "legacy", user_id: OWNER, version_number: 1, status: "active", activated_at: "2026-05-02T10:00:00Z", created_at: "2026-05-01T10:00:00Z", content: STARTER_TEMPLATE_CONTENT, controls: STARTER_TEMPLATE_CONTROLS },
    { id: "custom-v1", template_id: "custom", user_id: OWNER, version_number: 1, status: "active", activated_at: "2026-04-02T10:00:00Z", created_at: "2026-04-01T10:00:00Z", content: { title: "Власний", sections: [{ id: "a", heading: "Умови", body: "Текст із [[старим]] записом" }] }, controls: [{ id: "ok", type: "required_checkbox", label: "Згоден", required: true }] },
  ],
});
const where = () => screen.getByTestId("where").textContent;

beforeEach(() => {
  h.db = createFakeDb(legacy()); h.lang = "uk"; h.invoke.mockReset(); localStorage.clear();
  if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
});
afterEach(() => { const { result } = renderHook(() => useToast()); act(() => result.current.dismiss()); });

describe("Обрати шаблон on the templates page", () => {
  it("shows three documents, each with UA Українська and PL Polski, telling Add from Open", async () => {
    app("/settings/agreements");
    const list = await screen.findByRole("list", { name: "Обрати шаблон" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    const buttons = within(list).getAllByRole("button");
    expect(buttons).toHaveLength(6);
    await waitFor(() => expect(screen.getByRole("button", { name: "Відкрити: Інформована згода на отримання психологічних послуг (UA Українська)" })).toHaveAttribute("data-state", "existing"));
    for (const name of [
      "Додати: Świadoma zgoda na korzystanie z usług psychologicznych (PL Polski)",
      "Додати: Обробка персональних даних (UA Українська)",
      "Додати: Przetwarzanie danych osobowych (PL Polski)",
      "Додати: План безпеки у кризовій ситуації (UA Українська)",
      "Додати: Plan bezpieczeństwa w sytuacji kryzysowej (PL Polski)",
    ]) expect(screen.getByRole("button", { name })).toHaveAttribute("data-state", "new");
    expect(within(list).getByText(/перевірте текст із юристом або фахівцем із захисту даних/)).toBeInTheDocument();
    expect(screen.queryByText("Завантажити стартовий шаблон")).toBeNull(); // the single starter action is gone
    expect(screen.getByPlaceholderText(/Назва шаблону/)).toBeInTheDocument(); // manual creation stays
    // saved list: the renamed legacy starter is marked Ukrainian; a custom template keeps its old line
    const legacyCard = screen.getByText("Перейменована угода").closest("div")!;
    expect(within(legacyCard).getByTestId("doc-lang-uk")).toHaveTextContent("UAУкраїнська");
    expect(screen.getAllByTestId("doc-lang-uk")).toHaveLength(1);
    expect(screen.getByText(/Мова: UK/)).toBeInTheDocument();
  });

  it("adds only the chosen document as a draft and opens it in the editor; a second click adds nothing", async () => {
    app("/settings/agreements");
    const add = await screen.findByRole("button", { name: "Додати: Przetwarzanie danych osobowych (PL Polski)" });
    fireEvent.click(add); fireEvent.click(add);
    await waitFor(() => expect(where()).toMatch(/^\/settings\/agreements\/version\/agreement_template_versions-/));
    const added = db().rows("agreement_templates").filter((t) => !["legacy", "custom"].includes(t.id));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ language: "pl", is_system_starter: true, name: "Przetwarzanie danych osobowych", user_id: OWNER });
    const versions = db().rows("agreement_template_versions").filter((v) => v.template_id === added[0].id);
    expect(versions).toHaveLength(1);
    expect(versions[0]).toMatchObject({ version_number: 1, status: "draft" });
    expect(starterIdentity(versions[0].content)).toEqual({ starterKey: "personal_data", documentLanguage: "pl" });
    // the editor opened the Polish text
    expect(await screen.findByDisplayValue("1. Kto odpowiada za przetwarzanie danych")).toBeInTheDocument();
  });

  it("opens the saved template without writing anything", async () => {
    app("/settings/agreements");
    const before = JSON.stringify(db().tables);
    fireEvent.click(await screen.findByRole("button", { name: /^Відкрити: Інформована згода/ }));
    await waitFor(() => expect(where()).toBe("/settings/agreements/version/legacy-v1"));
    expect(JSON.stringify(db().tables)).toBe(before);
    expect(db().writes).toHaveLength(0);
  });

  it("shows the failure and leaves no half-made template", async () => {
    app("/settings/agreements");
    db().failNext("agreement_template_versions", "insert");
    fireEvent.click(await screen.findByRole("button", { name: /^Додати: План безпеки/ }));
    expect(await screen.findByText("Не вдалося додати шаблон")).toBeInTheDocument();
    expect(db().rows("agreement_templates")).toHaveLength(2);
    expect(where()).toBe("/settings/agreements");
    await waitFor(() => expect(screen.getByRole("button", { name: /^Додати: План безпеки/ })).not.toBeDisabled());
  });

  it("the document language does not follow the interface language", async () => {
    h.lang = "en";
    app("/settings/agreements");
    expect(await screen.findByRole("list", { name: "Choose a template" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add: План безпеки у кризовій ситуації (UA Українська)" }));
    await waitFor(() => expect(where()).toMatch(/version\/agreement_template_versions-/));
    const tpl = db().rows("agreement_templates").find((t) => t.name === "План безпеки у кризовій ситуації")!;
    expect(tpl.language).toBe("uk");
    expect(await screen.findByDisplayValue("Якщо є безпосередня небезпека")).toBeInTheDocument();
    expect(screen.getByText("Do not enter a client's personal details here: the template is reused.")).toBeInTheDocument();
  });
});

describe("editor keeps the identity", () => {
  it("saving a data notice keeps kind, language and the optional consent; no session block is offered", async () => {
    const { versionId } = await openOrCreateStarter(db(), OWNER, "personal_data", "pl");
    app(`/settings/agreements/version/${versionId}`);
    const title = await screen.findByDisplayValue("Przetwarzanie danych osobowych");
    expect(screen.queryByText("Формати зустрічей")).toBeNull();
    expect(screen.getByTestId("doc-lang-pl")).toBeInTheDocument();
    expect(screen.getByTestId("editor-markers").textContent).toMatch(/Незаповнених полів \[\[…\]\]: 1\d\./);
    fireEvent.change(title, { target: { value: "Informacja o danych" } });
    fireEvent.click(screen.getByRole("button", { name: /Save draft/ }));
    await waitFor(() => expect(db().rows("agreement_template_versions").find((v) => v.id === versionId)!.content.title).toBe("Informacja o danych"));
    const saved = db().rows("agreement_template_versions").find((v) => v.id === versionId)!;
    expect(starterIdentity(saved.content)).toEqual({ starterKey: "personal_data", documentLanguage: "pl" });
    expect(saved.controls).toEqual(starterControls("personal_data", "pl"));
    // renamed title: still found as the same starter, not added again
    expect(await openOrCreateStarter(db(), OWNER, "personal_data", "pl")).toMatchObject({ versionId, created: false });
  });

  it("the informed consent keeps its session block; a new draft of an active version keeps the identity", async () => {
    const { versionId, templateId } = await openOrCreateStarter(db(), OWNER, "informed_consent", "pl");
    db().rows("agreement_template_versions").find((v) => v.id === versionId)!.status = "active";
    app(`/settings/agreements/version/${versionId}`);
    expect(await screen.findByText("Формати зустрічей")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Edit \(new draft\)/ }));
    await waitFor(() => expect(db().rows("agreement_template_versions").filter((v) => v.template_id === templateId)).toHaveLength(2));
    const v2 = db().rows("agreement_template_versions").find((v) => v.template_id === templateId && v.version_number === 2)!;
    expect(starterIdentity(v2.content)).toEqual({ starterKey: "informed_consent", documentLanguage: "pl" });
  });

  it("an older unmarked template is saved without gaining a mark", async () => {
    db().rows("agreement_template_versions").find((v) => v.id === "legacy-v1")!.status = "draft";
    app("/settings/agreements/version/legacy-v1");
    await screen.findByDisplayValue(STARTER_TEMPLATE_CONTENT.title);
    expect(screen.getByText("Формати зустрічей")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Save draft/ }));
    await waitFor(() => expect(db().writes.some((w) => w.op === "update")).toBe(true));
    const c = db().rows("agreement_template_versions").find((v) => v.id === "legacy-v1")!.content;
    expect(c.starterKey).toBeUndefined(); expect(c.documentLanguage).toBeUndefined();
  });
});

describe("client card: individualised plan and the unfinished-field guard", () => {
  const card = () => app("/client", <ClientAgreementsCard clientId="client-1" clientEmail="client@example.test" clientName="Synthetic Client" />);
  async function activePlan() {
    const r = await openOrCreateStarter(db(), OWNER, "safety_plan", "uk");
    Object.assign(db().rows("agreement_template_versions").find((v) => v.id === r.versionId)!, { status: "active" });
    db().writes.length = 0;
    return r;
  }
  async function createDraft(templateId: string) {
    fireEvent.click(await screen.findByRole("button", { name: /Нова угода/ }));
    const picker = await screen.findByRole("combobox");
    fireEvent.change(picker, { target: { value: templateId } });
    fireEvent.click(screen.getByRole("button", { name: "Створити чернетку" }));
    await waitFor(() => expect(db().rows("agreement_instances")).toHaveLength(1));
  }

  it("shows the language in the picker, keeps it in the client's draft and snapshot, and refuses a link while fields are unfilled", async () => {
    const plan = await activePlan();
    card();
    fireEvent.click(await screen.findByRole("button", { name: /Нова угода/ }));
    const options = within(await screen.findByRole("combobox")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("UA · План безпеки у кризовій ситуації · v1");
    expect(options).toContain("UA · Перейменована угода · v1"); // the older Ukrainian starter
    expect(options).toContain("Власний шаблон · v1"); // custom: no language claimed
    fireEvent.click(screen.getByRole("button", { name: /Скасувати/ }));
    await createDraft(plan.templateId);
    const inst = db().rows("agreement_instances")[0];
    expect(starterIdentity(inst.content)).toEqual({ starterKey: "safety_plan", documentLanguage: "uk" });
    expect(starterIdentity(db().rows("agreement_revisions")[0].content_snapshot)).toEqual({ starterKey: "safety_plan", documentLanguage: "uk" });
    expect(await screen.findByTestId("doc-lang-uk")).toBeInTheDocument();
    // details the system has are already in the client's draft; the template keeps its tokens
    const pros = inst.content.sections.find((x: any) => x.id === "professionals").body;
    expect(pros).toContain("{{therapist.full_name}}, 000 111 222, [[ВКАЖІТЬ: години");
    expect(JSON.stringify(db().rows("agreement_template_versions").find((v) => v.id === plan.versionId)!.content)).toContain("{{therapist.phone}}");

    fireEvent.click(screen.getByRole("button", { name: /Створити посилання/ }));
    expect(await screen.findByText("Спершу заповніть документ")).toBeInTheDocument();
    expect(document.body.textContent).toMatch(/Натисніть «Кастомізувати» у чернетці клієнта, заповніть або видаліть ці поля і створіть посилання ще раз\./);
    expect(db().rows("agreement_invitations")).toHaveLength(0);
    expect(db().rows("agreement_instances")[0].status).toBe("draft");
  });

  it("personal answers go into the client's draft only; then the link is created", async () => {
    const plan = await activePlan();
    const templateBefore = JSON.stringify(db().rows("agreement_template_versions").find((v) => v.id === plan.versionId));
    card();
    await createDraft(plan.templateId);
    fireEvent.click(await screen.findByRole("button", { name: /Кастомізувати/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("textbox", { name: "Назва документа" })).toBeDisabled(); // title is seen before verification
    expect(within(dialog).getByText("Ці відомості зберігаються лише в документі цього клієнта, не в шаблоні.")).toBeInTheDocument();
    expect(within(dialog).getByTestId("draft-markers").textContent).toMatch(/Незаповнених полів \[\[…\]\]: 2\d/);
    within(dialog).getAllByRole("textbox").filter((el) => el.tagName === "TEXTAREA").forEach((el) => {
      const v = (el as HTMLTextAreaElement).value;
      if (v.includes("[[")) fireEvent.change(el, { target: { value: v.replace(/\[\[[\s\S]*?\]\]/g, "синтетична відповідь") } });
    });
    expect(within(dialog).queryByTestId("draft-markers")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Зберегти зміни" }));
    await waitFor(() => expect(db().rows("agreement_revisions")).toHaveLength(2));
    const inst = db().rows("agreement_instances")[0];
    expect(JSON.stringify(inst.content)).toContain("синтетична відповідь");
    expect(JSON.stringify(inst.content)).not.toContain("[[");
    expect(starterIdentity(inst.content)).toEqual({ starterKey: "safety_plan", documentLanguage: "uk" });
    expect(starterIdentity(db().rows("agreement_revisions")[1].content_snapshot)).toEqual({ starterKey: "safety_plan", documentLanguage: "uk" });
    expect(inst.content.title).toBe("План безпеки");
    // the reusable template is untouched
    expect(JSON.stringify(db().rows("agreement_template_versions").find((v) => v.id === plan.versionId))).toBe(templateBefore);
    expect(db().writes.filter((w) => w.table.startsWith("agreement_template"))).toHaveLength(0);

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /Створити посилання/ }));
    await waitFor(() => expect(db().rows("agreement_invitations")).toHaveLength(1));
    expect(db().rows("agreement_invitations")[0].revision_id).toBe(db().rows("agreement_revisions")[1].id);
    expect(db().rows("agreement_instances")[0].status).toBe("sent");
  });

  it("an older agreement that contains [[…]] is shared as before", async () => {
    card();
    await createDraft("custom");
    expect(screen.queryByTestId("doc-lang-uk")).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /Створити посилання/ }));
    await waitFor(() => expect(db().rows("agreement_invitations")).toHaveLength(1));
    expect(screen.queryByText("Спершу заповніть документ")).toBeNull();
  });
});

describe("client signing page", () => {
  const rendered = (key: "personal_data", lang: "pl") => ({
    content: starterContent(key, lang), controls: starterControls(key, lang),
  });
  function setup(acceptedLater = false) {
    localStorage.setItem("agreement-draft:tok", JSON.stringify({ step: "sign", sessionToken: "sess", otpExpiresAt: null, resendReadyAt: null, answers: {}, typedName: "", firstName: "", lastName: "", savedAt: Date.now() }));
    let accepted: any = null;
    h.invoke.mockImplementation(async (name: string, opts: any) => {
      if (name === "agreement-invitation-info") return { data: { therapist_name: "Synthetic Specialist", business_name: "", therapist_avatar_url: "", masked_email: "cl••••@example.test", agreement_title: "Przetwarzanie danych osobowych", language: "en", revoked: false, expired: false, already_accepted: false }, error: null };
      if (name === "agreement-access") return { data: { invitation_id: "i", instance_id: "n", revision_id: "r", status: "opened", already_accepted: !!accepted, accepted_at: accepted?.accepted_at ?? null, client_name: "Synthetic Client", therapist_name: "Synthetic Specialist", therapist_full_name: "Synthetic Specialist", language: "en", signed_at: accepted?.accepted_at ?? null, revision_number: 1, template_version_number: 1, acceptance: accepted, ...rendered("personal_data", "pl") }, error: null };
      if (name === "agreement-accept") { accepted = { id: "acc-1", answers: opts.body.answers, typed_name: opts.body.typed_name, accepted_at: "2026-12-17T16:20:00Z", evidence_hash: "abc" }; return { data: { ok: true, acceptance_id: "acc-1", accepted_at: accepted.accepted_at, evidence_hash: "abc" }, error: null }; }
      return { data: null, error: { message: "unexpected" } };
    });
    void acceptedLater;
  }

  it("Polish document under an English page: consent box starts off, signing with receipt only records no consent", async () => {
    h.lang = "en"; setup();
    app("/agreement/tok");
    const heading = await screen.findByRole("heading", { name: "Przetwarzanie danych osobowych", level: 1 });
    expect(heading.closest("article")).toHaveAttribute("lang", "pl");
    expect(screen.getByRole("button", { name: "Sign agreement" })).toBeInTheDocument(); // page chrome stays in the client's language
    const [receipt, consent] = screen.getAllByRole("checkbox");
    expect(receipt).toHaveAttribute("aria-checked", "false");
    expect(consent).toHaveAttribute("aria-checked", "false");
    expect(screen.getByLabelText(/Nieobowiązkowo: wyrażam zgodę/)).toBe(consent);

    // signing is refused without the receipt, and nothing is sent
    fireEvent.change(screen.getByLabelText(/Type your full name to sign/), { target: { value: "Synthetic Client" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign agreement" }));
    expect(h.invoke.mock.calls.filter((c) => c[0] === "agreement-accept")).toHaveLength(0);

    fireEvent.click(receipt);
    fireEvent.click(screen.getByRole("button", { name: "Sign agreement" }));
    await waitFor(() => expect(h.invoke.mock.calls.filter((c) => c[0] === "agreement-accept")).toHaveLength(1));
    const body = h.invoke.mock.calls.find((c) => c[0] === "agreement-accept")![1].body;
    expect(body.answers).toEqual({ receipt: true, "email-reminders-consent": false });

    // the signed copy is printed in the document's language
    fireEvent.click(await screen.findByRole("button", { name: /View document/ }));
    const copy = await screen.findByRole("dialog");
    expect(within(copy).getByText("Potwierdzenia klienta")).toBeInTheDocument();
    expect(within(copy).getByText("Język dokumentu: PL Polski")).toBeInTheDocument();
    expect(within(copy).queryByText("Client acknowledgements")).toBeNull();
  });

  it("an explicit tick is recorded as consent", async () => {
    h.lang = "en"; setup();
    app("/agreement/tok");
    await screen.findByRole("heading", { name: "Przetwarzanie danych osobowych", level: 1 });
    const [receipt, consent] = screen.getAllByRole("checkbox");
    fireEvent.click(receipt); fireEvent.click(consent);
    fireEvent.change(screen.getByLabelText(/Type your full name to sign/), { target: { value: "Synthetic Client" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign agreement" }));
    await waitFor(() => expect(h.invoke.mock.calls.filter((c) => c[0] === "agreement-accept")).toHaveLength(1));
    expect(h.invoke.mock.calls.find((c) => c[0] === "agreement-accept")![1].body.answers).toEqual({ receipt: true, "email-reminders-consent": true });
  });
});

describe("signed copy", () => {
  const base = { title: "T", sections: [], controls: [], answers: {}, clientName: "Synthetic Client", therapistName: "Synthetic Specialist", signedName: "Synthetic Client", acceptedAt: "2026-12-17T16:20:00Z", documentId: "d", versionLabel: "v1.1" };
  it("an older document without a saved language keeps the interface labels and the client's language", () => {
    h.lang = "en";
    render(<SignedAgreementDocument data={{ ...base, language: "fr" }} />);
    expect(screen.getByText("Client acknowledgements")).toBeInTheDocument();
    expect(screen.getByText(/: FR$/)).toBeInTheDocument();
  });
  it("a Ukrainian document is printed in Ukrainian under an English interface", () => {
    h.lang = "en";
    render(<SignedAgreementDocument data={{ ...base, language: "uk", documentLanguage: "uk" }} />);
    expect(screen.getByText("Підтвердження клієнта")).toBeInTheDocument();
    expect(screen.getByText("Мова документа: UA Українська")).toBeInTheDocument();
  });
});
