// Confirmed-income list: who paid, and filter / search / sort over the whole
// period result before it is cut into pages. Display only — no amounts change.

export const NO_CLIENT = "none";
export const INCOME_LIST_PAGE = 50;

/** Columns read for the list; the direct income→client link comes first. */
export const INCOME_REGISTRY_SELECT =
  "*, client:clients!income_client_id_fkey(id, name, status), appointments(clients(id, name, status), services(name))";

export interface IncomeClient { id: string; name: string; archived: boolean }

/**
 * The client of an income row. The stored link (income.client_id) is the
 * source of truth: it is what prepayments, manual and partial payments and
 * group participants carry. Only a row with no stored link falls back to the
 * client of its meeting. Never derived from the description text.
 */
export function incomeClient(row: any): IncomeClient | null {
  const pick = (c: any): IncomeClient | null =>
    c?.id ? { id: c.id, name: String(c.name ?? "").trim(), archived: c.status === "archived" } : null;
  if (row?.client_id) {
    const direct = pick(row.client);
    return direct && direct.id === row.client_id ? direct : null;
  }
  return pick(row?.appointments?.clients);
}

export type IncomeSort = "name" | "newest" | "oldest" | "amount";

export interface IncomeRefine {
  search?: string;
  /** "all", NO_CLIENT, or a client id. */
  client?: string;
  sort?: IncomeSort;
  lang?: string;
  /** Text shown in the Description column, so search matches what is visible. */
  describe?: (row: any) => string;
}

const cmpStr = (a: unknown, b: unknown) => { const x = String(a ?? ""), y = String(b ?? ""); return x < y ? -1 : x > y ? 1 : 0; };
/** Newest first: payment date, then creation time, then id — never ambiguous. */
const newestFirst = (a: any, b: any) => cmpStr(b.date, a.date) || cmpStr(b.created_at, a.created_at) || cmpStr(b.id, a.id);

export function refineIncome<T = any>(rows: T[], opts: IncomeRefine = {}): T[] {
  const q = (opts.search ?? "").trim().toLocaleLowerCase();
  const client = opts.client ?? "all";
  const sort = opts.sort ?? "newest";
  const list = (rows as any[]).filter((r) => {
    const c = incomeClient(r);
    if (client === NO_CLIENT) { if (c) return false; }
    else if (client !== "all" && c?.id !== client) return false;
    if (!q) return true;
    const hay = `${c?.name ?? ""} ${r.description ?? ""} ${opts.describe ? opts.describe(r) : ""}`.toLocaleLowerCase();
    return hay.includes(q);
  });
  if (sort === "name") {
    let collator: Intl.Collator;
    try { collator = new Intl.Collator(opts.lang || undefined, { sensitivity: "base", numeric: true }); }
    catch { collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true }); }
    list.sort((a, b) => {
      const ca = incomeClient(a), cb = incomeClient(b);
      if (!ca !== !cb) return ca ? -1 : 1; // rows without a client go last
      return (ca && cb ? collator.compare(ca.name, cb.name) || cmpStr(ca.id, cb.id) : 0) || newestFirst(a, b);
    });
  } else if (sort === "amount") list.sort((a, b) => Number(b.amount) - Number(a.amount) || newestFirst(a, b));
  else if (sort === "oldest") list.sort((a, b) => newestFirst(b, a));
  else list.sort(newestFirst);
  return list as T[];
}

export function incomePage<T>(rows: T[], page: number, size = INCOME_LIST_PAGE) {
  const totalPages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(0, page), totalPages - 1);
  return { rows: rows.slice(current * size, (current + 1) * size), page: current, totalPages, total: rows.length, from: rows.length ? current * size + 1 : 0, to: Math.min((current + 1) * size, rows.length) };
}
