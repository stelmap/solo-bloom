/**
 * Repeating meetings: the one generator every series uses, and turning an
 * existing one-off meeting into the first meeting of a new series.
 *
 * Times are practice wall clocks stored with a UTC label, so the generator
 * works in UTC and never shifts the hour.
 */

export interface SeriesRuleInput {
  client_id: string;
  service_id: string;
  time: string;
  duration_minutes: number;
  price: number;
  notes?: string;
  recurrence_type: string;
  interval_weeks: number;
  days_of_week: number[];
  start_date: string;
  end_date?: string;
  /** CHILD-03: who the series is for; absent = the client alone. */
  includes_child?: boolean;
  guardian_link_ids?: string[];
}

/**
 * How far ahead an open-ended series is filled in: at least twelve months from
 * today, and from October the whole of next year as well. The database job
 * `extend_recurring_series` uses the same rule (`recurring_series_horizon`) to
 * keep adding the following weeks, so a series never stops at a year's end.
 */
export function seriesHorizon(today: Date = new Date()): Date {
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate();
  // Twelve months ahead, clamped to the month's last day (29 Feb → 28 Feb).
  const lastDay = new Date(Date.UTC(y + 1, m + 1, 0)).getUTCDate();
  const rolling = new Date(Date.UTC(y + 1, m, Math.min(d, lastDay)));
  const nextYearEnd = new Date(Date.UTC(y + 1, 11, 31));
  return m >= 9 && nextYearEnd > rolling ? nextYearEnd : rolling;
}

/** yyyy-mm-dd of the day before the given moment's (UTC-labelled) calendar day. */
export function dayBefore(scheduledAt: string): string {
  const d = new Date(scheduledAt);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 1)).toISOString().slice(0, 10);
}

/**
 * What the series rule should say after "this and following" / "all" meetings
 * were changed, so the automatic continuation repeats the new time and values.
 * `movedTo` is the edited meeting's new start when the series was moved.
 */
export function ruleAfterSeriesEdit(
  rule: { days_of_week?: number[] | null },
  fields: Record<string, any>,
  moved?: { from: string; to: string },
): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of ["client_id", "service_id", "duration_minutes", "price", "notes", "includes_child", "guardian_link_ids"]) if (fields[k] !== undefined) out[k] = fields[k];
  if (moved) {
    const from = new Date(moved.from), to = new Date(moved.to);
    out.time = `${String(to.getUTCHours()).padStart(2, "0")}:${String(to.getUTCMinutes()).padStart(2, "0")}`;
    const dayMs = 86_400_000;
    const shift = Math.round((Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / dayMs);
    if (shift % 7 !== 0 && rule.days_of_week?.length) {
      out.days_of_week = [...new Set(rule.days_of_week.map((dow) => ((((dow - 1 + shift) % 7) + 7) % 7) + 1))].sort((a, b) => a - b);
    }
  }
  return out;
}

/**
 * Records how far an open-ended series has been filled, so the automatic
 * continuation starts after it and never re-creates a removed meeting.
 * Best effort: before the database change is applied the column does not
 * exist, and the job then falls back to the last existing meeting.
 */
export async function markSeriesFilled(db: any, rule: { id: string; end_date?: string | null; start_date: string }, today: Date = new Date()) {
  if (rule.end_date) return;
  const [sy, sm, sd] = rule.start_date.split("-").map(Number);
  const from = new Date(Math.max(new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime(), new Date(sy, sm - 1, sd).getTime()));
  const until = seriesHorizon(from).toISOString().slice(0, 10);
  try { await db.from("recurring_rules").update({ generated_until: until }).eq("id", rule.id); } catch { /* column not there yet */ }
}

export function generateRecurringAppointments(rule: any, userId: string, today: Date = new Date()) {
  const appointments: any[] = [];
  // Parse start_date as UTC to avoid timezone shifts
  const [sy, sm, sd] = (rule.start_date as string).split("-").map(Number);
  const startDate = new Date(Date.UTC(sy, sm - 1, sd));
  const endDate = rule.end_date
    ? (() => { const [ey, em, ed] = (rule.end_date as string).split("-").map(Number); return new Date(Date.UTC(ey, em - 1, ed)); })()
    : null;
  // Open-ended series: a rolling horizon, never the end of the starting year.
  const horizonFrom = new Date(Math.max(new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime(), new Date(sy, sm - 1, sd).getTime()));
  const maxDate = endDate || seriesHorizon(horizonFrom);
  const daysOfWeek: number[] = rule.days_of_week || [1];

  const currentWeekStart = new Date(startDate);
  const dayOfWeek = currentWeekStart.getUTCDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  currentWeekStart.setUTCDate(currentWeekStart.getUTCDate() + mondayOffset);

  const [h, m] = (rule.time || "09:00").split(":").map(Number);

  while (currentWeekStart <= maxDate) {
    for (const dow of daysOfWeek) {
      const aptDate = new Date(currentWeekStart);
      aptDate.setUTCDate(aptDate.getUTCDate() + (dow - 1));
      if (aptDate < startDate || aptDate > maxDate) continue;

      aptDate.setUTCHours(h, m, 0, 0);

      appointments.push({
        user_id: userId,
        client_id: rule.client_id,
        service_id: rule.service_id,
        scheduled_at: aptDate.toISOString(),
        duration_minutes: rule.duration_minutes,
        price: rule.price,
        notes: rule.notes || null,
        recurring_rule_id: rule.id,
        // CHILD-03: the series' people on every meeting; a plain client series adds nothing.
        ...(Array.isArray(rule.guardian_link_ids) && rule.guardian_link_ids.length > 0
          ? { includes_child: rule.includes_child !== false, guardian_link_ids: [...rule.guardian_link_ids] } : {}),
      });
    }
    currentWeekStart.setUTCDate(currentWeekStart.getUTCDate() + (rule.interval_weeks || 1) * 7);
  }
  return appointments;
}

/** Weekday of a yyyy-mm-dd date, 1 = Monday … 7 = Sunday (the series convention). */
export function repeatDayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

export interface ConvertToSeriesInput {
  appointmentId: string;
  userId: string;
  /** Private notes are deliberately not part of this: later meetings start empty. */
  rule: Omit<SeriesRuleInput, "notes">;
  /** Applied to each new meeting row (demo flag). */
  decorate?: (row: any) => any;
  /** Today, for the open-ended horizon (tests). */
  today?: Date;
}

export interface ConvertToSeriesResult {
  ruleId: string;
  /** Meetings in the series including the original one. */
  count: number;
  /** The meeting already belonged to a series; nothing was created. */
  alreadySeries: boolean;
}

/**
 * Makes an existing one-off meeting the first meeting of a new series.
 *
 * The original row is only linked to the series (same id, notes, payments);
 * later meetings are new rows from the shared generator. The link is claimed
 * with "only if not in a series yet", so a repeated save cannot build a second
 * series, and any failure undoes the link and the rule so the meeting stays a
 * one-off.
 */
export async function convertAppointmentToSeries(db: any, input: ConvertToSeriesInput): Promise<ConvertToSeriesResult> {
  const { appointmentId, userId, rule } = input;
  const decorate = input.decorate ?? ((row: any) => row);

  const { data: current, error: readErr } = await db.from("appointments")
    .select("id, scheduled_at, recurring_rule_id, group_session_id").eq("id", appointmentId).maybeSingle();
  if (readErr) throw readErr;
  if (!current) throw new Error("Appointment not found");
  if (current.group_session_id) throw new Error("Group meetings repeat through their group");
  if (current.recurring_rule_id) return { ruleId: current.recurring_rule_id, count: 0, alreadySeries: true };

  const { data: ruleRow, error: ruleErr } = await db.from("recurring_rules")
    .insert({ ...rule, user_id: userId }).select().single();
  if (ruleErr) throw ruleErr;
  const ruleId = ruleRow.id as string;

  let linked = false;
  try {
    const { data: claimed, error: claimErr } = await db.from("appointments")
      .update({ recurring_rule_id: ruleId }).eq("id", appointmentId).is("recurring_rule_id", null).select("id");
    if (claimErr) throw claimErr;
    if (!claimed || claimed.length === 0) {
      // Another save got there first: keep its series, drop ours.
      await db.from("recurring_rules").delete().eq("id", ruleId).eq("user_id", userId);
      const { data: again } = await db.from("appointments").select("recurring_rule_id").eq("id", appointmentId).maybeSingle();
      return { ruleId: again?.recurring_rule_id ?? ruleId, count: 0, alreadySeries: true };
    }
    linked = true;

    const firstMs = new Date(current.scheduled_at).getTime();
    const rows = generateRecurringAppointments(ruleRow, userId, input.today)
      .filter((row) => new Date(row.scheduled_at).getTime() !== firstMs)
      .map(decorate);
    if (rows.length > 0) {
      // One insert statement: either every later meeting is saved or none.
      const { error: insertErr } = await db.from("appointments").insert(rows);
      if (insertErr) throw insertErr;
    }
    await markSeriesFilled(db, ruleRow, input.today);
    return { ruleId, count: rows.length + 1, alreadySeries: false };
  } catch (error) {
    // Undo: later meetings first, then the link, and only then the rule, so the
    // original meeting can never be removed together with the rule.
    await db.from("appointments").delete().eq("recurring_rule_id", ruleId).neq("id", appointmentId);
    let unlinked = !linked;
    if (linked) {
      const { error: unlinkErr } = await db.from("appointments")
        .update({ recurring_rule_id: null }).eq("id", appointmentId).eq("recurring_rule_id", ruleId);
      unlinked = !unlinkErr;
    }
    if (unlinked) await db.from("recurring_rules").delete().eq("id", ruleId).eq("user_id", userId);
    throw error;
  }
}
