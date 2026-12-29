import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { CalendarPlus, NotebookPen, Repeat, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useToast } from "@/hooks/use-toast";
import { useParentWorkNotes, useSaveParentWorkNotes } from "@/hooks/useParentWork";
import { useLanguage } from "@/i18n/LanguageContext";
import { childGuardianText, relationText } from "@/i18n/childGuardianText";
import { parentWorkText } from "@/i18n/parentWorkText";
import type { GuardianLink } from "@/lib/childGuardians";
import { getDateLocale } from "@/lib/dateLocale";
import { participantsOf } from "@/lib/familyParticipants";
import { childRhythms, isHeld, isPlanned, kindStats, meetingKind, scheduleGuardians } from "@/lib/parentWork";
import { cn } from "@/lib/utils";

/**
 * CHILD-07: the "Parents" tab of a child's card. Read-only views over the child's own meetings and
 * the payments already linked to them, plus one private notes block and the optional rhythm.
 * It opens the existing meeting card and the existing "new meeting" form; it has no engine of its own.
 */
export function ParentsTab({ clientId, appointments, links, paidByApt, coveredIds, currency, statusLabels, renderRow, readOnly, moneyLoading, moneyError }: {
  clientId: string;
  /** Every meeting of this child (the same rows the rest of the card uses). */
  appointments: any[];
  /** This child's guardian links, archived ones included (they stay named in history). */
  links: GuardianLink[];
  paidByApt: Record<string, number>;
  coveredIds: Set<string>;
  currency: string;
  statusLabels: Record<string, string>;
  renderRow: (apt: any) => ReactNode;
  readOnly?: boolean;
  /** Meetings or payments are still loading / failed to load: say so instead of showing zeros. */
  moneyLoading?: boolean;
  moneyError?: boolean;
}) {
  const { lang } = useLanguage();
  const navigate = useNavigate();
  const { toast } = useToast();
  const P = parentWorkText(lang);
  const G = childGuardianText(lang);
  const locale = getDateLocale(lang);
  const day = (iso: string | null) => (iso ? format(new Date(`${iso.slice(0, 10)}T00:00:00`), "d MMM yyyy", { locale }) : "—");
  const nowIso = useMemo(() => new Date().toISOString(), [appointments]);

  const { data: savedNotes } = useParentWorkNotes(clientId);
  const save = useSaveParentWorkNotes(clientId);
  const linkName = (l: GuardianLink) => `${l.guardian?.full_name ?? G.partUnknown} — ${relationText(G, l).toLowerCase()}${l.archived_at ? `, ${G.partArchived}` : ""}`;

  // --- summary -------------------------------------------------------------------------------
  const rows = useMemo(() => appointments.filter((a) => !a.group_session_id), [appointments]);
  const parents = useMemo(() => kindStats(rows, "guardians", paidByApt, coveredIds), [rows, paidByApt, coveredIds]);
  const joint = useMemo(() => kindStats(rows, "joint", paidByApt, coveredIds), [rows, paidByApt, coveredIds]);
  const parentRows = rows.filter((a) => meetingKind(a) === "guardians");
  const lastParent = parentRows.filter(isHeld).map((a) => String(a.scheduled_at)).sort().pop() ?? null;
  const nextParent = parentRows.filter((a) => isPlanned(a, nowIso)).map((a) => String(a.scheduled_at)).sort()[0] ?? null;

  // --- reminders: set per guardian in the contact block, shown here as progress --------------
  const rhythms = useMemo(() => childRhythms(clientId, links, rows, nowIso), [clientId, links, rows, nowIso]);

  // --- private notes -------------------------------------------------------------------------
  const [notes, setNotes] = useState("");
  useEffect(() => { if (savedNotes !== undefined) setNotes(savedNotes); }, [savedNotes]);
  const notesDirty = savedNotes !== undefined && notes !== savedNotes;
  const persist = () => save.mutate(notes, { onSuccess: () => toast({ title: P.saved }), onError: () => toast({ title: P.saveError, variant: "destructive" }) });

  // --- list ----------------------------------------------------------------------------------
  const [kind, setKind] = useState<"guardians" | "joint">("guardians");
  const [q, setQ] = useState("");
  const [who, setWho] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const usedLinks = useMemo(() => {
    const ids = new Set(rows.flatMap((a) => participantsOf(a).guardian_link_ids));
    return links.filter((l) => ids.has(l.id));
  }, [rows, links]);
  const byId = useMemo(() => new Map(links.map((l) => [l.id, l])), [links]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((a) => {
      if (meetingKind(a) !== kind) return false;
      const ids = participantsOf(a).guardian_link_ids;
      if (who !== "all" && !ids.includes(who)) return false;
      if (status !== "all" && a.status !== status) return false;
      if (from && String(a.scheduled_at).slice(0, 10) < from) return false;
      if (!needle) return true;
      const text = [a.services?.name, ...ids.map((id) => byId.get(id)?.guardian?.full_name)].filter(Boolean).join(" ").toLowerCase();
      return text.includes(needle);
    }).sort((a, b) => String(b.scheduled_at).localeCompare(String(a.scheduled_at)));
  }, [rows, kind, q, who, status, from, byId]);
  const statuses = useMemo(() => [...new Set(rows.filter((a) => meetingKind(a) !== "client").map((a) => String(a.status)))], [rows]);

  const preselect = scheduleGuardians(clientId, links, rhythms);
  const schedule = () => navigate(`/calendar?new=1&clientId=${clientId}&guardians=${preselect.join(",")}&child=0`);
  const money = (n: number) => `${currency}${n.toFixed(2)}`;
  // Each tile spans three shared grid rows (label / value / helper), so every label area in a row is as
  // tall as the longest label and the numbers sit on one line whatever the language.
  const tile = (label: string, value: ReactNode, sub?: string | false, tone?: string) => (
    <div data-testid="parents-kpi-tile" className="row-span-3 mb-3 grid min-w-0 grid-rows-subgrid gap-y-0 rounded-lg border border-border bg-card px-3 py-2.5">
      <div className="text-xs leading-4 text-muted-foreground break-words">{label}</div>
      <div data-testid="parents-kpi-value" className={cn("mt-1 text-lg font-semibold leading-7 text-foreground break-words", tone)}>{moneyLoading ? "…" : value}</div>
      <div className="text-xs leading-4 text-muted-foreground break-words">{!moneyLoading && sub ? sub : null}</div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="space-y-2">
        <div data-testid="parents-kpi" className="-mb-3 grid grid-cols-2 gap-x-3 gap-y-0 sm:grid-cols-3 xl:grid-cols-6">
          {tile(P.kpiHeld, parents.held)}
          {tile(P.kpiPaid, parents.paid, parents.paidAhead > 0 && P.ofWhichAhead(parents.paidAhead))}
          {tile(P.kpiOpen, `${parents.partial} / ${parents.unpaid}`, parents.partialAhead > 0 ? P.ofWhichAhead(parents.partialAhead) : P.unpaidHeldOnly)}
          {tile(P.kpiPaidAmount, money(parents.paidAmount), parents.paidAheadAmount > 0 && P.ofWhichAhead(money(parents.paidAheadAmount)))}
          {tile(P.kpiOutstanding, money(parents.outstanding), parents.remainderAhead > 0 && P.remainderAhead(money(parents.remainderAhead)), parents.outstanding > 0 ? "text-destructive" : undefined)}
          {tile(P.kpiJoint, joint.held, joint.paid + joint.partial > 0 && P.jointPaid(joint.paid, money(joint.paidAmount)))}
        </div>
        {moneyError && <p role="alert" className="text-sm text-destructive">{P.moneyError}</p>}
        {moneyLoading && !moneyError && <p role="status" className="text-xs text-muted-foreground">{P.moneyLoading}</p>}
        <p className="text-xs text-muted-foreground">{P.kpiNote}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Meetings */}
          <div className="bg-card rounded-xl border border-border p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground flex items-center gap-2"><Users className="h-4 w-4 text-primary" /> {P.listTitle}</h3>
              {!readOnly && (
                <Button size="sm" onClick={schedule} disabled={preselect.length === 0}>
                  <CalendarPlus className="h-4 w-4 mr-1.5" /> {P.schedule}
                </Button>
              )}
            </div>
            {preselect.length === 0 && <p className="text-xs text-muted-foreground">{P.noGuardians}</p>}
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
              <div><span className="text-muted-foreground">{P.lastMeeting}: </span><span className="font-medium text-foreground">{day(lastParent)}</span></div>
              <div><span className="text-muted-foreground">{P.nextMeeting}: </span><span className="font-medium text-foreground">{day(nextParent)}</span></div>
            </div>
            <ToggleGroup type="single" size="sm" value={kind} onValueChange={(v) => v && setKind(v as any)} className="justify-start">
              <ToggleGroupItem value="guardians">{P.filterParents} · {parentRows.length}</ToggleGroupItem>
              <ToggleGroupItem value="joint">{P.filterJoint} · {rows.filter((a) => meetingKind(a) === "joint").length}</ToggleGroupItem>
            </ToggleGroup>
            {kind === "joint" && <p className="text-xs text-muted-foreground">{P.jointNote}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={P.search} aria-label={P.search} className="h-9" />
              <Select value={who} onValueChange={setWho}>
                <SelectTrigger className="h-9" aria-label={P.allGuardians}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{P.allGuardians}</SelectItem>
                  {usedLinks.map((l) => <SelectItem key={l.id} value={l.id}>{linkName(l)}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="h-9" aria-label={P.allStatuses}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{P.allStatuses}</SelectItem>
                  {statuses.map((s) => <SelectItem key={s} value={s}>{statusLabels[s] ?? s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={P.fromDate} title={P.fromDate} className="h-9" />
            </div>
            {list.length === 0
              ? <p className="text-sm text-muted-foreground text-center py-6">{P.emptyList}</p>
              : <div className="space-y-2">{list.map((a) => renderRow(a))}</div>}
          </div>
        </div>

        <div className="space-y-6">
          {/* Reminders per guardian */}
          <div className="bg-card rounded-xl border border-border p-5 space-y-3">
            <h3 className="font-semibold text-foreground flex items-center gap-2"><Repeat className="h-4 w-4 text-primary" /> {P.rhythmTitle}</h3>
            {rhythms.length === 0 ? <p className="text-sm text-muted-foreground">{P.rhythmEmpty}</p> : rhythms.map((r) => {
              const l = byId.get(r.linkId)!;
              return (
                <div key={r.linkId} className={cn("rounded-lg border px-3 py-2 space-y-1.5 text-sm", r.due ? "border-warning/40 bg-warning/10" : "border-border bg-muted/40")}>
                  <div className="font-medium text-foreground break-words">{linkName(l)}</div>
                  <div className="text-foreground">{P.progress(Math.min(r.progress, r.every), r.every)}</div>
                  <Progress value={Math.min(100, (r.progress / r.every) * 100)} className="h-1.5" />
                  {r.due && <div className="font-medium text-foreground">{P.dueNow}</div>}
                  {r.nextPlannedAt && <div className="text-muted-foreground">{P.plannedOn(day(r.nextPlannedAt))}</div>}
                  <div className="text-xs text-muted-foreground">{P.lastMeeting}: {day(r.lastHeldAt)}{l.parent_meeting_joint ? ` · ${P.countJoint.toLowerCase()}` : ""}</div>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground">{P.heldOnly}</p>
          </div>

          {/* Private notes */}
          <div className="bg-card rounded-xl border border-border p-5 space-y-3">
            <h3 className="font-semibold text-foreground flex items-center gap-2"><NotebookPen className="h-4 w-4 text-primary" /> {P.notesTitle}</h3>
            <p className="text-xs text-muted-foreground">{P.notesHint}</p>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={P.notesPlaceholder} rows={6} maxLength={20000} disabled={readOnly} aria-label={P.notesTitle} />
            {!readOnly && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-warning">{notesDirty ? P.unsaved : ""}</span>
                <Button size="sm" disabled={!notesDirty || save.isPending} onClick={persist}>{P.save}</Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
