import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, BellRing, Mail, Pencil, Phone, Plus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/i18n/LanguageContext";
import { childGuardianText } from "@/i18n/childGuardianText";
import { parentWorkText } from "@/i18n/parentWorkText";
import { Switch } from "@/components/ui/switch";
import { validEvery } from "@/lib/parentWork";
import { CLIENT_LANGUAGES } from "@/lib/clientLanguage";
import {
  GUARDIAN_PERMISSIONS, GUARDIAN_RELATIONSHIPS, NO_PERMISSIONS, activeLinks, guardianInputError, reusableContacts, sortedActiveLinks,
  type GuardianLink, type GuardianPermissions, type GuardianRelationship,
} from "@/lib/childGuardians";
import {
  isDuplicateLink, useAddGuardian, useArchiveGuardianLink, useGuardianContacts, useGuardianLinks, useUpdateGuardian,
} from "@/hooks/useGuardians";

type Form = GuardianPermissions & {
  mode: "new" | "existing"; guardianId: string;
  full_name: string; email: string; phone: string; communication_language: string; notes: string;
  relationship: GuardianRelationship; relationship_other: string; verified_note: string;
  /** CHILD-07: the practitioner's own reminder for this child and this contact. */
  remind: boolean; every: string; since: string; joint: boolean;
};
const EMPTY: Form = {
  mode: "new", guardianId: "", full_name: "", email: "", phone: "", communication_language: "", notes: "",
  relationship: "mother", relationship_other: "", verified_note: "", ...NO_PERMISSIONS,
  remind: false, every: "", since: "", joint: false,
};
const NONE = "none";

/** Parents and guardians of one child: contacts, per-child permissions, archive with history. */
export function GuardiansCard({ clientId, readOnly }: { clientId: string; readOnly?: boolean }) {
  const { lang, t } = useLanguage();
  const T = childGuardianText(lang);
  const P = parentWorkText(lang);
  const { toast } = useToast();
  const { data: allLinks = [], isError } = useGuardianLinks();
  const { data: contacts = [] } = useGuardianContacts();
  const add = useAddGuardian();
  const update = useUpdateGuardian();
  const archive = useArchiveGuardianLink();

  const links = useMemo(() => allLinks.filter((l) => l.client_id === clientId), [allLinks, clientId]);
  const active = sortedActiveLinks(links);
  const archived = links.filter((l) => l.archived_at);
  const reusable = reusableContacts(contacts, links);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<GuardianLink | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<GuardianLink | null>(null);
  const [reason, setReason] = useState("");
  const [showArchived, setShowArchived] = useState(false);

  const relLabel = (l: Pick<GuardianLink, "relationship" | "relationship_other">) =>
    l.relationship === "other" && l.relationship_other ? l.relationship_other : T.rel[l.relationship];
  const sharedCount = (guardianId: string) => activeLinks(allLinks).filter((l) => l.guardian_id === guardianId && l.client_id !== clientId).length;

  const openAdd = () => { setEditing(null); setForm(EMPTY); setError(null); setOpen(true); };
  const openEdit = (l: GuardianLink) => {
    setEditing(l); setError(null);
    setForm({
      mode: "new", guardianId: l.guardian_id,
      full_name: l.guardian?.full_name ?? "", email: l.guardian?.email ?? "", phone: l.guardian?.phone ?? "",
      communication_language: l.guardian?.communication_language ?? "", notes: l.guardian?.notes ?? "",
      relationship: l.relationship, relationship_other: l.relationship_other ?? "", verified_note: l.verified_note ?? "",
      is_primary: l.is_primary, is_payer: l.is_payer, receives_reminders: l.receives_reminders, is_verified_representative: l.is_verified_representative,
      remind: l.parent_meeting_every != null, every: l.parent_meeting_every != null ? String(l.parent_meeting_every) : "",
      since: l.parent_meeting_since ?? "", joint: !!l.parent_meeting_joint,
    });
    setOpen(true);
  };

  const existing = !editing && form.mode === "existing";
  const save = async () => {
    if (existing) {
      if (!form.guardianId) { setError(T.pickContact); return; }
    } else {
      const bad = guardianInputError(form);
      if (bad) { setError(bad === "name" ? T.errName : T.errEmail); return; }
    }
    const everyOk = /^\d+$/.test(form.every.trim()) && validEvery(Number(form.every));
    if (form.remind && !everyOk) { setError(P.everyInvalid); return; }
    const contact = { full_name: form.full_name, email: form.email, phone: form.phone, communication_language: form.communication_language || null, notes: form.notes };
    const link = {
      relationship: form.relationship, relationship_other: form.relationship_other, verified_note: form.verified_note,
      is_primary: form.is_primary, is_payer: form.is_payer, receives_reminders: form.receives_reminders, is_verified_representative: form.is_verified_representative,
      parent_meeting_every: form.remind ? Number(form.every) : null, parent_meeting_since: form.since || null, parent_meeting_joint: form.joint,
    };
    try {
      if (editing) await update.mutateAsync({ linkId: editing.id, clientId, guardianId: editing.guardian_id, contact, link });
      else if (existing) await add.mutateAsync({ clientId, guardianId: form.guardianId, link });
      else await add.mutateAsync({ clientId, contact, link });
      setOpen(false);
      toast({ title: T.saved });
    } catch (e) {
      setError(isDuplicateLink(e) ? T.errDuplicate : T.errGeneric);
    }
  };

  const doArchive = async (l: GuardianLink, on: boolean) => {
    try {
      await archive.mutateAsync({ linkId: l.id, archive: on, reason });
      setArchiveTarget(null); setReason("");
      toast({ title: on ? T.archivedToast : T.restoredToast });
    } catch (e) {
      toast({ title: isDuplicateLink(e) ? T.errDuplicate : T.errGeneric, variant: "destructive" });
    }
  };

  const busy = add.isPending || update.isPending;
  const row = (l: GuardianLink, isArchived = false) => (
    <li key={l.id} className={`flex items-start justify-between gap-3 py-2.5 ${isArchived ? "opacity-70" : ""}`}>
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium text-foreground break-words">
          {l.guardian?.full_name} <span className="font-normal text-muted-foreground">· {relLabel(l)}</span>
        </p>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
          {l.guardian?.phone && <span className="inline-flex items-center gap-1 break-all"><Phone className="h-3 w-3" />{l.guardian.phone}</span>}
          {l.guardian?.email && <span className="inline-flex items-center gap-1 break-all"><Mail className="h-3 w-3" />{l.guardian.email}</span>}
        </div>
        <div className="flex flex-wrap gap-1">
          {GUARDIAN_PERMISSIONS.filter((p) => l[p]).map((p) => (
            <Badge key={p} variant={p === "is_primary" ? "default" : "secondary"} className="text-[10px]">{T[`perm_${p}`]}</Badge>
          ))}
          {!isArchived && l.parent_meeting_every != null && (
            <Badge variant="outline" className="text-[10px] gap-1 border-primary/40 text-primary"><BellRing className="h-3 w-3" />{P.remindBadge(l.parent_meeting_every)}</Badge>
          )}
          {isArchived && l.archive_reason && <span className="text-xs text-muted-foreground">{l.archive_reason}</span>}
        </div>
      </div>
      {!readOnly && (
        <div className="flex shrink-0 gap-1">
          {!isArchived && (
            <Button variant="ghost" size="icon" className="size-8" aria-label={`${T.edit}: ${l.guardian?.full_name ?? ""}`} onClick={() => openEdit(l)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          {isArchived ? (
            <Button variant="ghost" size="icon" className="size-8" aria-label={`${T.restore}: ${l.guardian?.full_name ?? ""}`} onClick={() => doArchive(l, false)}>
              <ArchiveRestore className="h-3.5 w-3.5" />
            </Button>
          ) : (
            <Button variant="ghost" size="icon" className="size-8" aria-label={`${T.archive}: ${l.guardian?.full_name ?? ""}`} onClick={() => { setReason(""); setArchiveTarget(l); }}>
              <Archive className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      )}
    </li>
  );

  return (
    <section className="bg-card rounded-xl border border-border p-5" data-testid="guardians-card" aria-labelledby="guardians-title">
      <div className="flex items-center justify-between gap-3">
        <h3 id="guardians-title" className="flex items-center gap-2 font-semibold text-foreground"><Users className="h-4 w-4 text-primary" />{T.guardiansTitle}</h3>
        {!readOnly && <Button variant="outline" size="sm" onClick={openAdd}><Plus className="h-4 w-4 mr-1" />{T.addGuardian}</Button>}
      </div>
      {isError ? <p className="mt-3 text-sm text-destructive">{T.loadError}</p>
        : active.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">{T.guardiansEmpty}</p>
        : <ul className="mt-2 divide-y divide-border">{active.map((l) => row(l))}</ul>}
      {archived.length > 0 && (
        <div className="mt-2 border-t border-border pt-2">
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" aria-expanded={showArchived} onClick={() => setShowArchived((v) => !v)}>
            {T.archivedList(archived.length)}
          </button>
          {showArchived && <ul className="divide-y divide-border">{archived.map((l) => row(l, true))}</ul>}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl w-[calc(100vw-2rem)] max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing ? T.edit : T.addGuardian}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            {!editing && reusable.length > 0 && (
              <div className="flex gap-2" role="group" aria-label={T.addGuardian}>
                {(["new", "existing"] as const).map((m) => (
                  <Button key={m} type="button" size="sm" variant={form.mode === m ? "default" : "outline"} aria-pressed={form.mode === m}
                    onClick={() => { setError(null); setForm((f) => ({ ...f, mode: m, guardianId: "" })); }}>
                    {m === "new" ? T.newContact : T.existingContact}
                  </Button>
                ))}
              </div>
            )}
            {existing ? (
              <div className="space-y-1.5">
                <Label htmlFor="g-existing">{T.existingContact}</Label>
                <Select value={form.guardianId || undefined} onValueChange={(v) => setForm((f) => ({ ...f, guardianId: v }))}>
                  <SelectTrigger id="g-existing"><SelectValue placeholder={T.pickContact} /></SelectTrigger>
                  <SelectContent>
                    {reusable.map((c) => <SelectItem key={c.id} value={c.id}>{c.full_name}{c.phone || c.email ? ` · ${c.phone || c.email}` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {editing && sharedCount(editing.guardian_id) > 0 && <p className="sm:col-span-2 rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">{T.sharedContact}</p>}
                <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="g-name">{T.guardianName} *</Label>
                  <Input id="g-name" value={form.full_name} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} /></div>
                <div className="space-y-1.5"><Label htmlFor="g-phone">{T.phone}</Label>
                  <Input id="g-phone" value={form.phone} maxLength={50} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} /></div>
                <div className="space-y-1.5"><Label htmlFor="g-email">{T.email}</Label>
                  <Input id="g-email" type="email" value={form.email} maxLength={320} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></div>
                <div className="space-y-1.5"><Label htmlFor="g-lang">{T.language}</Label>
                  <Select value={form.communication_language || NONE} onValueChange={(v) => setForm((f) => ({ ...f, communication_language: v === NONE ? "" : v }))}>
                    <SelectTrigger id="g-lang"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{T.languageNone}</SelectItem>
                      {CLIENT_LANGUAGES.map((c) => <SelectItem key={c} value={c}>{t(`clientLang.option.${c}` as any)}</SelectItem>)}
                    </SelectContent>
                  </Select></div>
                <div className="space-y-1.5"><Label htmlFor="g-note">{T.note}</Label>
                  <Input id="g-note" value={form.notes} maxLength={2000} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} /></div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="g-rel">{T.relationship}</Label>
                <Select value={form.relationship} onValueChange={(v) => setForm((f) => ({ ...f, relationship: v as GuardianRelationship }))}>
                  <SelectTrigger id="g-rel"><SelectValue /></SelectTrigger>
                  <SelectContent>{GUARDIAN_RELATIONSHIPS.map((r) => <SelectItem key={r} value={r}>{T.rel[r]}</SelectItem>)}</SelectContent>
                </Select></div>
              {form.relationship === "other" && (
                <div className="space-y-1.5"><Label htmlFor="g-rel-other">{T.relOther}</Label>
                  <Input id="g-rel-other" value={form.relationship_other} maxLength={100} onChange={(e) => setForm((f) => ({ ...f, relationship_other: e.target.value }))} /></div>
              )}
            </div>
            <fieldset className="rounded-lg border border-border p-3 space-y-2">
              <legend className="px-1 text-sm font-semibold text-foreground">{T.permissionsTitle}</legend>
              <p className="text-xs text-muted-foreground">{T.permHint}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {GUARDIAN_PERMISSIONS.map((p) => (
                  <div key={p} className="flex items-center gap-2">
                    <Checkbox id={`g-${p}`} checked={form[p]} onCheckedChange={(v) => setForm((f) => ({ ...f, [p]: v === true }))} />
                    <Label htmlFor={`g-${p}`} className="cursor-pointer font-normal">{T[`perm_${p}`]}</Label>
                  </div>
                ))}
              </div>
              {form.receives_reminders && <p className="text-xs text-muted-foreground">{T.remindersNotYet}</p>}
              {form.is_verified_representative && (
                <div className="space-y-1.5"><Label htmlFor="g-verified-note">{T.verifiedNote}</Label>
                  <Input id="g-verified-note" value={form.verified_note} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, verified_note: e.target.value }))} /></div>
              )}
            </fieldset>
            {/* The practitioner's own reminder: deliberately apart from the permissions above. */}
            <fieldset className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
              <legend className="px-1 text-sm font-semibold text-foreground inline-flex items-center gap-1.5"><BellRing className="h-3.5 w-3.5 text-primary" />{P.remindTitle}</legend>
              <p className="text-xs text-muted-foreground">{P.remindHint}</p>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="g-remind" className="cursor-pointer font-normal">{P.remindEnable}</Label>
                <Switch id="g-remind" checked={form.remind}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, remind: v, since: v && !f.since ? new Date().toISOString().slice(0, 10) : f.since }))} />
              </div>
              {form.remind && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Label htmlFor="g-every" className="font-normal">{P.every}</Label>
                    <Input id="g-every" inputMode="numeric" value={form.every} maxLength={3} className="h-9 w-16"
                      onChange={(e) => setForm((f) => ({ ...f, every: e.target.value }))} />
                    <span className="text-muted-foreground">{P.unitSessions}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                    <div className="space-y-1"><Label htmlFor="g-since" className="font-normal text-xs text-muted-foreground">{P.since}</Label>
                      <Input id="g-since" type="date" value={form.since} className="h-9" onChange={(e) => setForm((f) => ({ ...f, since: e.target.value }))} /></div>
                    <div className="flex items-center gap-2 pb-2">
                      <Checkbox id="g-joint" checked={form.joint} onCheckedChange={(v) => setForm((f) => ({ ...f, joint: v === true }))} />
                      <Label htmlFor="g-joint" className="cursor-pointer font-normal">{P.countJoint}</Label>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">{P.heldOnly}</p>
                </div>
              )}
            </fieldset>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{T.cancel}</Button>
            <Button onClick={save} disabled={busy}>{T.save}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!archiveTarget} onOpenChange={(o) => !o && setArchiveTarget(null)}>
        <DialogContent className="max-w-md w-[calc(100vw-2rem)]">
          <DialogHeader>
            <DialogTitle>{T.archiveTitle}</DialogTitle>
            <DialogDescription>{archiveTarget?.guardian?.full_name}. {T.archiveDesc}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5"><Label htmlFor="g-archive-reason">{T.archiveReason}</Label>
            <Input id="g-archive-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setArchiveTarget(null)}>{T.cancel}</Button>
            <Button onClick={() => archiveTarget && doArchive(archiveTarget, true)} disabled={archive.isPending}>{T.archive}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
