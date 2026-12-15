export type SeriesScope = "this" | "following" | "all";
export type SeriesBlock = { id: string; date: string; start: string; end: string; seriesId?: string | null };

const DAY_MS = 86_400_000;
const toUtc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

export function dayDiff(from: string, to: string) {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function shiftIsoDate(iso: string, days: number) {
  return new Date(toUtc(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** A block offers series options only when other occurrences share its series. */
export function isRecurringBlock(blocks: SeriesBlock[], block: SeriesBlock) {
  return !!block.seriesId && blocks.some(b => b.id !== block.id && b.seriesId === block.seriesId);
}

/** Occurrences covered by the chosen option; earlier ones are never part of "following". */
export function scopeTargets(blocks: SeriesBlock[], block: SeriesBlock, scope: SeriesScope): SeriesBlock[] {
  if (scope === "this" || !block.seriesId) return [block];
  return blocks.filter(b =>
    b.id === block.id || (b.seriesId === block.seriesId && (scope === "all" || b.date >= block.date)),
  );
}

/** Resulting date/time of every covered occurrence: same new times, dates moved by the same number of days. */
export function plannedSeriesChange(
  blocks: SeriesBlock[], block: SeriesBlock, scope: SeriesScope,
  next: { date: string; start: string; end: string },
) {
  const shift = dayDiff(block.date, next.date);
  return scopeTargets(blocks, block, scope).map(b => ({
    id: b.id,
    date: b.id === block.id ? next.date : shiftIsoDate(b.date, shift),
    start: next.start,
    end: next.end,
  }));
}
