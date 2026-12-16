type ExpectedDebt = {
  id: string;
  kind: string;
  amount: number;
  price?: number;
  client_id?: string | null;
  clients?: { name?: string | null } | null;
  appointments?: { scheduled_at?: string | null } | null;
};

/** Render debt rows from the same participant-level ledger as the summary. */
export function unpaidPaymentRows<T extends ExpectedDebt>(debts: T[]) {
  return debts.filter(debt => debt.kind !== 'opening' && Number(debt.amount) > 0).map(debt => {
    const remaining = Number(debt.amount);
    const price = Math.max(Number(debt.price ?? remaining), remaining);
    return { debt, price, paid: Math.round((price - remaining) * 100) / 100, remaining };
  });
}

type RowLike = { debt: { client_id?: string | null; appointments?: { scheduled_at?: string | null } | null }; remaining: number };

/**
 * One scope for every "unpaid meetings" counter (Dashboard, Calendar header, Payments → Unpaid).
 * `due` = meetings whose start time has passed; `early` = meetings that were closed with a debt
 * before their start time (a real charge, but not overdue yet), listed as a separate labelled
 * category instead of inflating or silently dropping from the count. Times are practice
 * wall-clock milliseconds, as stored. Clients are counted only when the row has a client id.
 */
export function splitUnpaidRows<T extends RowLike>(rows: T[], nowWallMs: number) {
  const due: T[] = []; const early: T[] = [];
  for (const row of rows) {
    const at = row.debt.appointments?.scheduled_at;
    const ms = at ? new Date(at).getTime() : NaN;
    (Number.isFinite(ms) && ms > nowWallMs ? early : due).push(row);
  }
  const sum = (list: T[]) => Math.round(list.reduce((s, r) => s + Number(r.remaining || 0), 0) * 100) / 100;
  const clients = (list: T[]) => new Set(list.map((r) => r.debt.client_id).filter(Boolean)).size;
  return { due, early, dueTotal: sum(due), earlyTotal: sum(early), dueClients: clients(due), earlyClients: clients(early) };
}
