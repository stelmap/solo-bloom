import { useMemo } from "react";
import { useAppointments, useClients } from "@/hooks/useData";
import { useGuardianLinks } from "@/hooks/useGuardians";
import { useLanguage } from "@/i18n/LanguageContext";
import { parentWorkText } from "@/i18n/parentWorkText";
import { dueParentMeetings } from "@/lib/parentWork";

/**
 * CHILD-07: children whose parent meeting is due, with ready-made wording. Used by BOTH the Dashboard's
 * "Needs attention" card and the shared attention list of the Calendar, from the same meetings, clients
 * and guardian links the Parents tab reads. It refreshes with those lists (completing or reopening a
 * meeting, booking or holding a parent meeting, changing a reminder); it does not depend on the plan or month.
 */
export function useParentMeetingsDue() {
  const { lang } = useLanguage();
  const { data: appointments } = useAppointments();
  const { data: clients } = useClients();
  const { data: links } = useGuardianLinks();
  return useMemo(() => {
    const PW = parentWorkText(lang);
    const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(lang, { day: "numeric", month: "short" });
    return dueParentMeetings(links ?? [], (clients ?? []) as any[], (appointments ?? []) as any[], new Date().toISOString()).map((d) => ({
      ...d,
      path: `/clients/${d.id}?tab=parents`,
      /** True when none of the due guardians has a meeting booked yet. */
      needsBooking: d.guardians.some((g) => !g.plannedAt),
      summary: d.guardians.map((g) => `${g.name} ${g.progress}/${g.every}${g.plannedAt ? ` — ${PW.plannedOn(day(g.plannedAt))}` : ""}`).join("; "),
    }));
  }, [links, clients, appointments, lang]);
}
