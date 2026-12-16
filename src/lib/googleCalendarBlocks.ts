// External Google busy time, split into per-day segments for the Calendar grid.
// Values are practice wall clocks labelled UTC, like meetings.
export type ExternalBlockRow = { id: string; wall_start: string; wall_end: string; is_all_day: boolean };
/** lane/lanes place busy segments that overlap each other side by side, so each one stays visible. */
export type BusySegment = { id: string; startMin: number; endMin: number; allDay: boolean; lane: number; lanes: number };
export type MinuteRange = { startMin: number; endMin: number };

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
      (map[key] ||= []).push({ id: `${row.id}:${key}`, startMin: (s - day) / 60_000, endMin: (e - day) / 60_000, allDay: row.is_all_day, lane: 0, lanes: 1 });
    }
  }
  for (const key of Object.keys(map)) assignLanes(map[key]);
  return map;
}

function assignLanes(segments: BusySegment[]) {
  segments.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin || a.id.localeCompare(b.id));
  let cluster: BusySegment[] = [];
  let clusterEnd = -1;
  let laneEnds: number[] = [];
  const close = () => { for (const seg of cluster) seg.lanes = laneEnds.length; };
  for (const seg of segments) {
    if (cluster.length && seg.startMin >= clusterEnd) { close(); cluster = []; laneEnds = []; }
    let lane = laneEnds.findIndex((end) => end <= seg.startMin);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(seg.endMin); } else laneEnds[lane] = seg.endMin;
    seg.lane = lane;
    cluster.push(seg);
    clusterEnd = Math.max(clusterEnd, seg.endMin);
  }
  close();
}

export function overlapsAnyRange(startMin: number, endMin: number, ranges: MinuteRange[] | undefined): boolean {
  return !!ranges?.some((r) => r.startMin < endMin && r.endMin > startMin);
}

/** Share of the day column left to meetings when busy time sits beside them. */
export const MEETING_SHARE_BESIDE_BUSY = 62;

/** The hour cell that draws a segment: its start hour, or the first visible hour when it starts earlier. */
export function segmentAnchorHour(seg: BusySegment, firstHour: number, lastHourExclusive: number): number | null {
  if (seg.endMin <= firstHour * 60 || seg.startMin >= lastHourExclusive * 60) return null;
  return Math.max(firstHour, Math.floor(seg.startMin / 60));
}
