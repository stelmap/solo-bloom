// External Google busy time, split into per-day segments for the Calendar grid.
// Values are practice wall clocks labelled UTC, like meetings.
export type ExternalBlockRow = { id: string; wall_start: string; wall_end: string; is_all_day: boolean };
export type BusySegment = { id: string; startMin: number; endMin: number; allDay: boolean };

const DAY = 86_400_000;

export function busySegmentsByDate(rows: ExternalBlockRow[]): Record<string, BusySegment[]> {
  const map: Record<string, BusySegment[]> = {};
  for (const row of rows) {
    const start = Date.parse(row.wall_start);
    const end = Date.parse(row.wall_end);
    if (!(end > start)) continue;
    for (let day = Math.floor(start / DAY) * DAY; day < end; day += DAY) {
      const s = Math.max(start, day);
      const e = Math.min(end, day + DAY);
      if (e <= s) continue;
      const key = new Date(day).toISOString().slice(0, 10);
      (map[key] ||= []).push({ id: `${row.id}:${key}`, startMin: (s - day) / 60_000, endMin: (e - day) / 60_000, allDay: row.is_all_day });
    }
  }
  return map;
}

/** The hour cell that draws a segment: its start hour, or the first visible hour when it starts earlier. */
export function segmentAnchorHour(seg: BusySegment, firstHour: number, lastHourExclusive: number): number | null {
  if (seg.endMin <= firstHour * 60 || seg.startMin >= lastHourExclusive * 60) return null;
  return Math.max(firstHour, Math.floor(seg.startMin / 60));
}
