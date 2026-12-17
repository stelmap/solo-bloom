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
}

export function generateRecurringAppointments(rule: any, userId: string) {
  const appointments: any[] = [];
  // Parse start_date as UTC to avoid timezone shifts
  const [sy, sm, sd] = (rule.start_date as string).split("-").map(Number);
  const startDate = new Date(Date.UTC(sy, sm - 1, sd));
  const endDate = rule.end_date
    ? (() => { const [ey, em, ed] = (rule.end_date as string).split("-").map(Number); return new Date(Date.UTC(ey, em - 1, ed)); })()
    : null;
  const maxDate = endDate || new Date(Date.UTC(sy, 11, 31)); // default: end of current year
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
    const rows = generateRecurringAppointments(ruleRow, userId)
      .filter((row) => new Date(row.scheduled_at).getTime() !== firstMs)
      .map(decorate);
    if (rows.length > 0) {
      // One insert statement: either every later meeting is saved or none.
      const { error: insertErr } = await db.from("appointments").insert(rows);
      if (insertErr) throw insertErr;
    }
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
