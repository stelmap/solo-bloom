import { describe, it, expect } from "vitest";
import { incomeClient, refineIncome, incomePage, NO_CLIENT, INCOME_REGISTRY_SELECT } from "@/lib/incomeRegistry";
import { incomeClientText } from "@/i18n/incomeClientText";

// Synthetic data only. Two owners; the list itself is owner-scoped by row-level security.
const cl = (id: string, name: string, status = "active") => ({ id, name, status });
const anna = cl("c-anna", "Анна Шевченко"), bohdan = cl("c-bohdan", "Богдан Коваль"), ivan = cl("c-ivan", "Іван Архівний", "archived"), zoya = cl("c-zoya", "Зоя Мельник");
let n = 0;
const row = (o: any) => ({ id: `i-${String(++n).padStart(3, "0")}`, user_id: "owner-1", amount: 100, date: "2026-12-01", created_at: `2026-12-01T10:00:${String(n % 60).padStart(2, "0")}Z`, source: "manual", description: "", client_id: null, client: null, appointments: null, ...o });

const prepayment = row({ client_id: anna.id, client: anna, description: "Prepayment (4 sessions)", amount: 400, date: "2026-12-05" });
const manual = row({ client_id: bohdan.id, client: bohdan, description: "Оплата готівкою", amount: 50, date: "2026-12-03" });
const partial = row({ client_id: bohdan.id, client: bohdan, description: "Часткова оплата", amount: 20, date: "2026-12-04" });
// Group meeting: the meeting itself has no single client; the payer is the stored participant.
const groupAttendee = row({ source: "appointment", client_id: zoya.id, client: zoya, appointments: { clients: null, services: { name: "Група" } }, amount: 30, date: "2026-12-06" });
const viaMeeting = row({ source: "appointment", client_id: null, appointments: { clients: anna, services: { name: "Консультація" } }, amount: 80, date: "2026-12-02" });
const noClient = row({ description: "Лекція для школи Шевченка", amount: 300, date: "2026-12-07" });
const archived = row({ client_id: ivan.id, client: ivan, description: "Оплата", amount: 70, date: "2026-12-01" });
const base = [prepayment, manual, partial, groupAttendee, viaMeeting, noClient, archived];

describe("FIN-INCOME-CLIENT-01 — who the income belongs to", () => {
  it("uses the stored client link for prepayment, manual, partial and group participant rows", () => {
    expect(incomeClient(prepayment)?.name).toBe("Анна Шевченко");
    expect(incomeClient(manual)?.id).toBe(bohdan.id);
    expect(incomeClient(partial)?.id).toBe(bohdan.id);
    expect(incomeClient(groupAttendee)?.name).toBe("Зоя Мельник");
  });
  it("prefers the stored link over the meeting's client", () => {
    expect(incomeClient(row({ client_id: zoya.id, client: zoya, appointments: { clients: anna } }))?.id).toBe(zoya.id);
  });
  it("falls back to the meeting's client only when no link is stored", () => {
    expect(incomeClient(viaMeeting)?.id).toBe(anna.id);
  });
  it("never guesses a client from the description", () => {
    expect(incomeClient(noClient)).toBeNull();
    expect(incomeClient(row({ description: "Анна Шевченко — оплата" }))).toBeNull();
  });
  it("keeps the archived client's name and marks it", () => {
    expect(incomeClient(archived)).toEqual({ id: ivan.id, name: "Іван Архівний", archived: true });
  });
  it("reads the direct client link in the list query", () => {
    expect(INCOME_REGISTRY_SELECT).toContain("client:clients!income_client_id_fkey(id, name, status)");
  });
});

describe("FIN-INCOME-CLIENT-01 — filter, search and sort over the whole result", () => {
  // 60 more rows for Anna spread over what used to be the second page.
  const many = [...base, ...Array.from({ length: 60 }, (_, k) => row({ client_id: anna.id, client: anna, amount: 10 + k, date: `2026-11-${String((k % 28) + 1).padStart(2, "0")}`, description: `Зустріч ${k}` }))];

  it("client filter finds every row of that client, beyond the first 50", () => {
    const anna_rows = refineIncome(many, { client: anna.id });
    expect(anna_rows).toHaveLength(62); // prepayment + via meeting + 60
    expect(anna_rows.every((r: any) => incomeClient(r)?.id === anna.id)).toBe(true);
    const p2 = incomePage(anna_rows, 1);
    expect([p2.totalPages, p2.total, p2.from, p2.to, p2.rows.length]).toEqual([2, 62, 51, 62, 12]);
  });
  it("counts and pages are those of the filtered result", () => {
    const all = incomePage(refineIncome(many), 0);
    expect([all.total, all.totalPages, all.rows.length]).toEqual([67, 2, 50]);
    expect(incomePage(refineIncome(many, { client: bohdan.id }), 5)).toMatchObject({ page: 0, total: 2, totalPages: 1 });
  });
  it("'no client' shows only unlinked rows", () => {
    expect(refineIncome(many, { client: NO_CLIENT }).map((r: any) => r.id)).toEqual([noClient.id]);
  });
  it("searches by client name and by description, case-insensitively", () => {
    expect(refineIncome(base, { search: "коваль" }).map((r: any) => r.id).sort()).toEqual([manual.id, partial.id].sort());
    expect(refineIncome(base, { search: "ШЕВЧЕНК" }).map((r: any) => r.id).sort()).toEqual([prepayment.id, viaMeeting.id, noClient.id].sort());
    expect(refineIncome(base, { search: "готівкою" }).map((r: any) => r.id)).toEqual([manual.id]);
    expect(refineIncome(base, { search: "передоплата", describe: (r) => (r.id === prepayment.id ? "Передоплата (4)" : "") }).map((r: any) => r.id)).toEqual([prepayment.id]);
    expect(refineIncome(base, { search: "немає такого" })).toEqual([]);
  });
  it("search and client filter combine", () => {
    expect(refineIncome(many, { client: anna.id, search: "Зустріч 5" }).length).toBe(11); // 5, 50–59
  });
  it("sorts by client name across everything, unlinked last, newest first inside a client", () => {
    const sorted = refineIncome(many, { sort: "name", lang: "uk" });
    const names = sorted.map((r: any) => incomeClient(r)?.name ?? null);
    expect(names.slice(0, 62).every((x) => x === "Анна Шевченко")).toBe(true);
    expect(names.slice(62)).toEqual(["Богдан Коваль", "Богдан Коваль", "Зоя Мельник", "Іван Архівний", null]);
    expect(sorted[0].id).toBe(prepayment.id); // 5 Dec is Anna's newest
    expect(sorted.slice(62, 64).map((r: any) => r.id)).toEqual([partial.id, manual.id]);
  });
  it("gives the same order however the input is shuffled", () => {
    const want = refineIncome(many, { sort: "name", lang: "uk" }).map((r: any) => r.id);
    const shuffled = [...many].sort((a, b) => (a.id.charCodeAt(4) * 7 + a.amount) % 13 - (b.id.charCodeAt(4) * 7 + b.amount) % 13).reverse();
    expect(refineIncome(shuffled, { sort: "name", lang: "uk" }).map((r: any) => r.id)).toEqual(want);
    for (const sort of ["newest", "oldest", "amount"] as const)
      expect(refineIncome(shuffled, { sort }).map((r: any) => r.id)).toEqual(refineIncome(many, { sort }).map((r: any) => r.id));
  });
  it("date and amount orders use deterministic tie-breakers", () => {
    const a = row({ date: "2026-10-01", created_at: "2026-10-01T09:00:00Z", amount: 5 }), b = row({ date: "2026-10-01", created_at: "2026-10-01T09:00:00Z", amount: 5 });
    expect(refineIncome([a, b], { sort: "newest" }).map((r: any) => r.id)).toEqual([b.id, a.id]);
    expect(refineIncome([b, a], { sort: "oldest" }).map((r: any) => r.id)).toEqual([a.id, b.id]);
    expect(refineIncome([a, b], { sort: "amount" }).map((r: any) => r.id)).toEqual([b.id, a.id]);
  });
  it("does not change rows or amounts", () => {
    const before = JSON.stringify(many);
    const out = refineIncome(many, { sort: "name", search: "а" });
    expect(JSON.stringify(many)).toBe(before);
    const sum = (l: any[]) => l.reduce((s, r) => s + Number(r.amount), 0);
    expect(sum(refineIncome(many))).toBe(sum(many));
    expect(out.every((r: any) => many.includes(r))).toBe(true);
  });
  it("a second owner's rows are handled independently", () => {
    const other = [row({ user_id: "owner-2", client_id: "c-x", client: cl("c-x", "Анна Шевченко") })];
    expect(refineIncome(other, { client: anna.id })).toEqual([]); // same name, different client record
    expect(refineIncome(other, { search: "анна" })).toHaveLength(1);
  });
});

describe("FIN-INCOME-CLIENT-01 — wording", () => {
  it("has the column and the unlinked label in six languages", () => {
    expect(incomeClientText("uk")).toMatchObject({ column: "Клієнт", noClient: "Без клієнта" });
    for (const l of ["uk", "en", "ru", "pl", "fr", "de"]) {
      const t = incomeClientText(l);
      expect(t.column && t.noClient && t.archived && t.searchPlaceholder && t.found(1, 2) && t.openClient("x") && t.loadError).toBeTruthy();
    }
    expect(incomeClientText("xx").column).toBe("Client");
  });
});
