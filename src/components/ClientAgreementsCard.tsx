import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/i18n/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { FileSignature, Plus, Copy, Link as LinkIcon, Ban, ExternalLink, ChevronDown, ChevronUp, Mail, Eye, Trash2, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { format } from "date-fns";
import { AgreementStatusTimeline } from "@/components/AgreementStatusTimeline";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { SessionFormatsBlock, stripLegacySessionFormatsSection } from "@/components/SessionFormatsBlock";
import { buildVarMap, interpolateText, splitClientName, notSpecifiedLabel } from "@/lib/agreementInterpolate";
import { SignedAgreementDocument, useSignedPdfLabels } from "@/components/SignedAgreementDocument";
import { downloadSignedAgreementPdf, type SignedAgreementData } from "@/lib/signedAgreementPdf";
import { Download, FileCheck2 } from "lucide-react";
import { describeError } from "@/lib/errorMessages";
import { requestEmail } from "@/lib/emailOutcome";
import { emailFailureMessage } from "@/i18n/emailOutcomeText";
import { documentLanguageOf, hasSessionBlock, isTitleLocked, markersBlockingLink, starterIdentity, templateIdentity, type DocumentLanguage } from "@/lib/agreementStarters";
import { DocumentLanguageBadge } from "@/components/agreements/DocumentLanguageBadge";
import { agreementCatalogText } from "@/i18n/agreementCatalogText";
import { prefillAgreement, registrationLine } from "@/lib/agreementPrefill";


type Template = {
  id: string;
  name: string;
  description: string | null;
  is_system_starter?: boolean | null;
};
type ActiveVersion = {
  id: string;
  template_id: string;
  version_number: number;
  content: any;
  controls: any;
};
type Instance = {
  id: string;
  status: string;
  created_at: string;
  updated_at: string;
  template_version_id: string;
  current_revision_id: string | null;
  content: any;
  controls: any;
};
type Invitation = {
  id: string;
  instance_id: string;
  expires_at: string;
  revoked_at: string | null;
  opened_at: string | null;
  verified_at: string | null;
  accepted_at: string | null;
  created_at: string;
};

// SHA-256 hex helper
async function sha256Hex(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const LANGUAGE_BADGE_CODE: Record<DocumentLanguage, string> = { uk: "UA", pl: "PL" };

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  sent: "bg-accent text-accent-foreground",
  opened: "bg-primary/10 text-primary",
  verified: "bg-primary/15 text-primary",
  accepted: "bg-success/15 text-success",
  revoked: "bg-destructive/15 text-destructive",
  expired: "bg-muted text-muted-foreground",
};

export function ClientAgreementsCard({ clientId, clientEmail, clientName, maxItems }: { clientId: string; clientEmail: string | null; clientName: string; maxItems?: number }) {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const catalogText = agreementCatalogText(lang);
  const [instances, setInstances] = useState<Instance[]>([]);
  const [templates, setTemplates] = useState<Array<Template & { activeVersion: ActiveVersion | null }>>([]);
  const [invitations, setInvitations] = useState<Record<string, Invitation | undefined>>({});
  const [loading, setLoading] = useState(true);
  const [newOpen, setNewOpen] = useState(false);
  const [pickedTemplate, setPickedTemplate] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [linkDialog, setLinkDialog] = useState<{ open: boolean; url: string }>({ open: false, url: "" });
  const [sendingEmail, setSendingEmail] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [previewInst, setPreviewInst] = useState<Instance | null>(null);
  const [deleteInst, setDeleteInst] = useState<Instance | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [editInst, setEditInst] = useState<Instance | null>(null);
  const [editContent, setEditContent] = useState<any>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [therapistProfile, setTherapistProfile] = useState<{ full_name: string; business_name: string }>({ full_name: "", business_name: "" });
  const [signedDocs, setSignedDocs] = useState<Record<string, SignedAgreementData[]>>({});
  const [signedView, setSignedView] = useState<SignedAgreementData | null>(null);
  const [clientLanguage, setClientLanguage] = useState<string>("en");
  const pdfLabels = useSignedPdfLabels();

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name, business_name")
        .eq("user_id", user.id)
        .maybeSingle();
      if (prof) setTherapistProfile({ full_name: (prof as any).full_name || "", business_name: (prof as any).business_name || "" });
    })();
  }, [user]);

  /** Variables for one document: its saved language decides dates and fallbacks, the client's language is the legacy fallback. */
  const varsFor = useMemo(() => (content: unknown) => {
    const { first, last } = splitClientName(clientName);
    return buildVarMap({
      clientFirstName: first,
      clientLastName: last,
      clientEmail: clientEmail || "",
      therapistFullName: therapistProfile.full_name,
      therapistBusinessName: therapistProfile.business_name,
      language: documentLanguageOf(content) ?? clientLanguage,
      signedAt: null,
    });
  }, [clientName, clientEmail, therapistProfile, clientLanguage]);
  const previewVars = useMemo(() => varsFor(previewInst?.content), [varsFor, previewInst]);

  function prepareSigned(d: SignedAgreementData): SignedAgreementData {
    const { first, last } = splitClientName(clientName);
    const docLanguage = d.documentLanguage || clientLanguage;
    const vars = buildVarMap({
      clientFirstName: first,
      clientLastName: last,
      clientEmail: clientEmail || "",
      therapistFullName: therapistProfile.full_name,
      therapistBusinessName: therapistProfile.business_name,
      language: docLanguage,
      signedAt: d.acceptedAt,
    });
    return {
      ...d,
      title: interpolateText(d.title, vars),
      sections: (d.sections || []).map((sec) => ({
        ...sec,
        heading: interpolateText(sec.heading || "", vars),
        body: interpolateText(sec.body || "", vars),
      })),
      controls: (d.controls || []).map((c) => ({ ...c, label: interpolateText(c.label || "", vars) })),
      therapistName: therapistProfile.full_name || therapistProfile.business_name || notSpecifiedLabel(docLanguage),
      language: docLanguage,
    };
  }

  function openEdit(inst: Instance) {
    // Deep clone so edits don't mutate list state before saving
    setEditContent(JSON.parse(JSON.stringify(inst.content ?? { title: "", sections: [] })));
    setEditInst(inst);
  }

  async function saveEdit() {
    if (!user || !editInst || !editContent) return;
    setSavingEdit(true);
    try {
      const contentString = JSON.stringify({ c: editContent, k: editInst.controls });
      const contentHash = await sha256Hex(contentString);

      // Bump revision so the snapshot reflects the customization
      const { data: existingRevs } = await supabase
        .from("agreement_revisions")
        .select("revision_number")
        .eq("instance_id", editInst.id)
        .order("revision_number", { ascending: false })
        .limit(1);
      const nextNum = ((existingRevs?.[0] as any)?.revision_number ?? 0) + 1;

      const { data: rev, error: revErr } = await supabase
        .from("agreement_revisions")
        .insert({
          instance_id: editInst.id,
          user_id: user.id,
          revision_number: nextNum,
          content_snapshot: editContent,
          controls_snapshot: editInst.controls,
          content_hash: contentHash,
        })
        .select()
        .single();
      if (revErr) throw revErr;

      const { error: updErr } = await supabase
        .from("agreement_instances")
        .update({ content: editContent, current_revision_id: rev.id })
        .eq("id", editInst.id);
      if (updErr) throw updErr;

      await supabase.from("agreement_audit_events").insert({
        instance_id: editInst.id,
        user_id: user.id,
        event_type: "instance_customized",
        metadata: { revision_number: nextNum },
      });

      toast({ title: t("agreements.edit.saved") });
      setEditInst(null);
      setEditContent(null);
      await load();
    } catch (e: any) {
      toast({ title: t("agreements.edit.saveFail"), description: describeError(e?.message), variant: "destructive" });
    } finally {
      setSavingEdit(false);
    }
  }


  async function load() {
    if (!user) return;
    setLoading(true);

    const [{ data: ins }, { data: tpls }, { data: vers }] = await Promise.all([
      supabase.from("agreement_instances").select("*").eq("client_id", clientId).order("created_at", { ascending: false }),
      supabase.from("agreement_templates").select("id,name,description,is_system_starter"),
      supabase.from("agreement_template_versions").select("id,template_id,version_number,content,controls,status").eq("status", "active"),
    ]);

    const instList = (ins ?? []) as Instance[];
    setInstances(instList);

    const active = new Map<string, ActiveVersion>();
    (vers ?? []).forEach((v: any) => active.set(v.template_id, v));
    setTemplates((tpls ?? []).map((tpl: any) => ({ ...tpl, activeVersion: active.get(tpl.id) ?? null })));

    if (instList.length) {
      const { data: invs } = await supabase
        .from("agreement_invitations")
        .select("*")
        .in("instance_id", instList.map((i) => i.id))
        .order("created_at", { ascending: false });
      const byInst: Record<string, Invitation> = {};
      (invs ?? []).forEach((inv: any) => {
        if (!byInst[inv.instance_id]) byInst[inv.instance_id] = inv;
      });
      setInvitations(byInst);
    } else {
      setInvitations({});
    }

    // Signed documents (immutable acceptance records) per instance
    const { data: clientRow } = await supabase
      .from("clients")
      .select("communication_language")
      .eq("id", clientId)
      .maybeSingle();
    const lang = String((clientRow as any)?.communication_language || "en");
    setClientLanguage(lang);

    const { data: accs } = await supabase
      .from("agreement_acceptances")
      .select("id, instance_id, revision_id, answers, typed_name, accepted_at, evidence_hash")
      .eq("client_id", clientId)
      .order("accepted_at", { ascending: false });

    const accList = (accs ?? []) as any[];
    if (accList.length) {
      const { data: revs } = await supabase
        .from("agreement_revisions")
        .select("id, revision_number, content_snapshot, controls_snapshot")
        .in("id", accList.map((a) => a.revision_id));
      const revById = new Map<string, any>((revs ?? []).map((r: any) => [r.id, r]));
      const grouped: Record<string, SignedAgreementData[]> = {};
      for (const a of accList) {
        const rev = revById.get(a.revision_id);
        if (!rev) continue;
        const content = rev.content_snapshot || {};
        const inst = instList.find((i) => i.id === a.instance_id);
        const tv = (vers ?? []).find((v: any) => v.id === inst?.template_version_id) as any;
        const item: SignedAgreementData = {
          title: content.title || "",
          sections: content.sections || [],
          sessionFormats: content.sessionFormats ?? null,
          cycleLength: content.cycleLength ?? null,
          frequency: content.frequency ?? null,
          controls: (rev.controls_snapshot || []) as any[],
          answers: (a.answers || {}) as Record<string, boolean | string>,
          clientName,
          therapistName: "",  // filled by prepareSigned
          signedName: a.typed_name || "",
          acceptedAt: a.accepted_at,
          language: lang,
          documentLanguage: documentLanguageOf(content),
          documentId: a.id,
          versionLabel: `v${tv?.version_number ?? 1}.${rev.revision_number ?? 1}`,
          evidenceHash: a.evidence_hash || "",
        };
        (grouped[a.instance_id] ||= []).push(item);
      }
      setSignedDocs(grouped);
    } else {
      setSignedDocs({});
    }

    setLoading(false);
  }

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [clientId, user?.id]);

  const availableTemplates = templates.filter((tpl) => tpl.activeVersion);
  /** Document language of a template in the picker: saved in its active version, or the pre-AGR-06 Ukrainian starter. */
  const templateLanguage = (tpl: Template & { activeVersion: ActiveVersion | null }): DocumentLanguage | null =>
    tpl.activeVersion ? templateIdentity(tpl, [tpl.activeVersion])?.documentLanguage ?? null : null;

  async function createInstance() {
    if (!user || !pickedTemplate) return;
    const tpl = availableTemplates.find((t) => t.id === pickedTemplate);
    if (!tpl || !tpl.activeVersion) return;
    setCreating(true);
    try {
      // Details the system already has go into this client's draft only; the template keeps its tokens.
      const [{ data: prof }, { data: cl }] = await Promise.all([
        supabase.from("profiles").select("business_name, business_id, business_address, phone, public_email").eq("user_id", user.id).maybeSingle(),
        supabase.from("clients").select("phone").eq("id", clientId).maybeSingle(),
      ]);
      const filled = prefillAgreement(tpl.activeVersion.content, tpl.activeVersion.controls, {
        therapistEmail: (prof as any)?.public_email || user.email,
        therapistPhone: (prof as any)?.phone,
        therapistAddress: (prof as any)?.business_address,
        therapistRegistration: registrationLine((prof as any)?.business_name, (prof as any)?.business_id),
        clientPhone: (cl as any)?.phone,
      });
      const { data: inst, error } = await supabase
        .from("agreement_instances")
        .insert({
          user_id: user.id,
          client_id: clientId,
          template_version_id: tpl.activeVersion.id,
          status: "draft",
          content: filled.content,
          controls: filled.controls,
        })
        .select()
        .single();
      if (error) throw error;

      const contentString = JSON.stringify({ c: filled.content, k: filled.controls });
      const contentHash = await sha256Hex(contentString);

      const { data: rev, error: revErr } = await supabase
        .from("agreement_revisions")
        .insert({
          instance_id: inst.id,
          user_id: user.id,
          revision_number: 1,
          content_snapshot: filled.content,
          controls_snapshot: filled.controls,
          content_hash: contentHash,
        })
        .select()
        .single();
      if (revErr) throw revErr;

      await supabase.from("agreement_instances").update({ current_revision_id: rev.id }).eq("id", inst.id);
      await supabase.from("agreement_audit_events").insert({
        instance_id: inst.id, user_id: user.id, event_type: "instance_created", metadata: { template_id: tpl.id },
      });

      toast({ title: t("agreements.toast.created") });
      setNewOpen(false);
      setPickedTemplate("");
      await load();
    } catch (e: any) {
      toast({ title: t("agreements.toast.createFail"), description: describeError(e.message), variant: "destructive" });
    } finally {
      setCreating(false);
    }
  }

  async function generateInvitation(instance: Instance) {
    if (!user) return;
    if (!clientEmail) {
      toast({ title: t("agreements.toast.needEmail"), variant: "destructive" });
      return;
    }
    if (!instance.current_revision_id) {
      toast({ title: t("agreements.toast.noRevision"), variant: "destructive" });
      return;
    }
    // Catalogue documents are not shared while editable [[…]] fields are still unfilled.
    const unfinished = markersBlockingLink(instance.content, instance.controls);
    if (unfinished.length > 0) {
      toast({ title: catalogText.blockedTitle, description: catalogText.blockedDesc(unfinished.length, t("agreements.card.customize")), variant: "destructive" });
      return;
    }
    try {
      const token = randomToken();
      const tokenHash = await sha256Hex(token);
      const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

      const { error } = await supabase.from("agreement_invitations").insert({
        user_id: user.id,
        instance_id: instance.id,
        revision_id: instance.current_revision_id,
        client_id: clientId,
        token_hash: tokenHash,
        email_bound: clientEmail.trim().toLowerCase(),
        expires_at: expiresAt,
      });
      if (error) throw error;

      if (instance.status === "draft") {
        await supabase.from("agreement_instances").update({ status: "sent" }).eq("id", instance.id);
      }
      await supabase.from("agreement_audit_events").insert({
        instance_id: instance.id, user_id: user.id, event_type: "invitation_created",
      });

      const url = `${window.location.origin}/agreement/${token}`;
      try { await navigator.clipboard.writeText(url); } catch {}
      setLinkDialog({ open: true, url });
      await load();
    } catch (e: any) {
      toast({ title: t("agreements.toast.linkFail"), description: describeError(e.message), variant: "destructive" });
    }
  }

  async function revokeInvitation(instance: Instance) {
    if (!user) return;
    const inv = invitations[instance.id];
    if (!inv || inv.revoked_at || inv.accepted_at) return;
    const { error } = await supabase
      .from("agreement_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", inv.id);
    if (error) {
      toast({ title: t("agreements.toast.revokeFail"), description: describeError(error.message), variant: "destructive" });
      return;
    }
    await supabase.from("agreement_instances").update({ status: "revoked" }).eq("id", instance.id);
    await supabase.from("agreement_audit_events").insert({
      instance_id: instance.id, user_id: user.id, event_type: "invitation_revoked",
    });
    toast({ title: t("agreements.toast.revoked") });
    await load();
  }

  async function deleteInstance(instance: Instance) {
    if (!user) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from("agreement_instances").delete().eq("id", instance.id);
      if (error) throw error;
      toast({ title: t("agreements.toast.deleted") });
      setDeleteInst(null);
      await load();
    } catch (e: any) {
      toast({ title: t("agreements.toast.deleteFail"), description: describeError(e?.message), variant: "destructive" });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="bg-card rounded-xl border border-border p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-foreground flex items-center gap-2">
          <FileSignature className="h-4 w-4 text-primary" /> {t("agreements.card.title")}
        </h3>
        <Button size="sm" variant="outline" onClick={() => setNewOpen(true)} disabled={availableTemplates.length === 0}>
          <Plus className="h-3.5 w-3.5 mr-1" /> {t("agreements.card.new")}
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : instances.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {availableTemplates.length === 0 ? t("agreements.card.noTemplates") : t("agreements.card.empty")}
        </p>
      ) : (
        <div className="space-y-3">
          {(maxItems ? instances.slice(0, maxItems) : instances).map((inst) => {
            const tplName = templates.find((tp) => tp.activeVersion?.id === inst.template_version_id)?.name
              ?? t("agreements.card.agreement");
            const inv = invitations[inst.id];
            const instLanguage = documentLanguageOf(inst.content);
            const canLink = inst.status !== "accepted" && inst.status !== "revoked";
            const canRevoke = inv && !inv.revoked_at && !inv.accepted_at && inst.status !== "accepted";
            return (
              <div key={inst.id} className="border border-border rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-sm text-foreground flex flex-wrap items-center gap-2">
                      {tplName}
                      {instLanguage && <DocumentLanguageBadge language={instLanguage} label={catalogText.documentLanguage} short />}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {format(new Date(inst.created_at), "d MMM yyyy, HH:mm")}
                    </div>
                  </div>
                  <Badge variant="outline" className={`text-xs ${STATUS_STYLE[inst.status] || ""}`}>
                    {t(`agreements.status.${inst.status}`)}
                  </Badge>
                </div>
                {inv && (
                  <div className="text-xs text-muted-foreground">
                    {inv.revoked_at
                      ? t("agreements.card.linkRevoked")
                      : inv.accepted_at
                        ? t("agreements.card.linkAccepted")
                        : t("agreements.card.linkExpires", { date: format(new Date(inv.expires_at), "d MMM yyyy") })}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => setPreviewInst(inst)}>
                    <Eye className="h-3.5 w-3.5 mr-1" /> {t("agreements.card.preview")}
                  </Button>
                  {canLink && (
                    <Button size="sm" variant="outline" onClick={() => generateInvitation(inst)}>
                      <LinkIcon className="h-3.5 w-3.5 mr-1" />
                      {inv && !inv.revoked_at ? t("agreements.card.regenerate") : t("agreements.card.generateLink")}
                    </Button>
                  )}
                  {canRevoke && (
                    <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => revokeInvitation(inst)}>
                      <Ban className="h-3.5 w-3.5 mr-1" /> {t("agreements.card.revoke")}
                    </Button>
                  )}
                  {inst.status === "draft" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => openEdit(inst)}>
                        <Pencil className="h-3.5 w-3.5 mr-1" /> {t("agreements.card.customize")}
                      </Button>
                      <Button size="sm" variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleteInst(inst)}>
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> {t("common.delete")}
                      </Button>
                    </>
                  )}
                  {(signedDocs[inst.id] ?? []).slice(0, 1).map((doc) => (
                    <span key={doc.documentId} className="contents">
                      <Button size="sm" variant="outline" onClick={() => setSignedView(prepareSigned(doc))}>
                        <FileCheck2 className="h-3.5 w-3.5 mr-1" /> {t("signed.viewDocument")}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadSignedAgreementPdf(prepareSigned(doc), pdfLabels)}>
                        <Download className="h-3.5 w-3.5 mr-1" /> {t("signed.downloadPdf")}
                      </Button>
                    </span>
                  ))}

                  <Button
                    size="sm"
                    variant="ghost"
                    className="ml-auto"
                    onClick={() => setExpanded((s) => ({ ...s, [inst.id]: !s[inst.id] }))}
                  >
                    {expanded[inst.id] ? (
                      <><ChevronUp className="h-3.5 w-3.5 mr-1" /> {t("agreements.timeline.hide")}</>
                    ) : (
                      <><ChevronDown className="h-3.5 w-3.5 mr-1" /> {t("agreements.timeline.show")}</>
                    )}
                  </Button>
                </div>
                {expanded[inst.id] && (
                  <div className="pt-2 border-t border-border">
                    <div className="text-xs font-medium text-muted-foreground mb-1">
                      {t("agreements.timeline.title")}
                    </div>
                    <AgreementStatusTimeline
                      data={{
                        instanceCreatedAt: inst.created_at,
                        invitationCreatedAt: inv?.created_at,
                        openedAt: inv?.opened_at,
                        verifiedAt: inv?.verified_at,
                        acceptedAt: inv?.accepted_at,
                        revokedAt: inv?.revoked_at,
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("agreements.new.title")}</DialogTitle>
            <DialogDescription>{t("agreements.new.subtitle", { name: clientName })}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm text-muted-foreground">{t("agreements.new.template")}</label>
            <Select value={pickedTemplate} onValueChange={setPickedTemplate}>
              <SelectTrigger><SelectValue placeholder={t("agreements.new.selectTemplate")} /></SelectTrigger>
              <SelectContent>
                {availableTemplates.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {templateLanguage(tpl) ? `${LANGUAGE_BADGE_CODE[templateLanguage(tpl)!]} · ` : ""}{tpl.name} · v{tpl.activeVersion?.version_number}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {availableTemplates.length === 0 && (
              <p className="text-xs text-muted-foreground">{t("agreements.new.noneActive")}</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={createInstance} disabled={!pickedTemplate || creating}>
              {creating ? t("common.loading") : t("agreements.new.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={linkDialog.open} onOpenChange={(open) => setLinkDialog((s) => ({ ...s, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("agreements.link.title")}</DialogTitle>
            <DialogDescription>{t("agreements.link.subtitle")}</DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs break-all font-mono">{linkDialog.url}</div>
          <DialogFooter className="flex flex-wrap gap-2 sm:justify-end">
            <Button variant="outline" size="sm" onClick={() => window.open(linkDialog.url, "_blank")}>
              <ExternalLink className="h-3.5 w-3.5 mr-1" /> {t("agreements.link.open")}
            </Button>
            <Button variant="outline" size="sm" disabled={!clientEmail || sendingEmail} onClick={async () => {
              if (!clientEmail) return;
              setSendingEmail(true);
              try {
                const { data: prof } = await supabase
                  .from("profiles")
                  .select("full_name, business_name, language")
                  .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "")
                  .maybeSingle();
                const specialistName =
                  (prof as any)?.business_name ||
                  (prof as any)?.full_name ||
                  t("agreements.link.defaultSpecialist");
                const result = await requestEmail("send-agreement-invitation-email", {
                  clientId,
                  agreementUrl: linkDialog.url,
                  clientName,
                  specialistName,
                  language: (prof as any)?.language || "en",
                });
                if (result.ok === false) {
                  toast({ title: t("agreements.link.emailFailed"), description: emailFailureMessage(lang, result.code, "retry"), variant: "destructive" });
                } else {
                  toast({ title: t("agreements.link.emailSent") });
                }
              } catch (e: any) {
                toast({ title: t("agreements.link.emailFailed"), description: describeError(e?.message), variant: "destructive" });
              } finally {
                setSendingEmail(false);
              }
            }}>
              <Mail className="h-3.5 w-3.5 mr-1" /> {sendingEmail ? t("common.loading") : t("agreements.link.email")}
            </Button>
            <Button size="sm" onClick={async () => {
              try { await navigator.clipboard.writeText(linkDialog.url); toast({ title: t("agreements.link.copied") }); } catch {}
            }}>
              <Copy className="h-3.5 w-3.5 mr-1" /> {t("agreements.link.copy")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!signedView} onOpenChange={(open) => !open && setSignedView(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{signedView?.title}</DialogTitle>
          </DialogHeader>
          {signedView && <SignedAgreementDocument data={signedView} />}
          <div className="flex flex-wrap gap-2 justify-end pt-2">
            {signedView && (
              <Button variant="outline" onClick={() => downloadSignedAgreementPdf(signedView, pdfLabels)}>
                <Download className="h-4 w-4 mr-1" /> {t("signed.downloadPdf")}
              </Button>
            )}
            <Button variant="ghost" onClick={() => setSignedView(null)}>{t("common.close")}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!previewInst} onOpenChange={(open) => !open && setPreviewInst(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{interpolateText(previewInst?.content?.title || "", previewVars) || t("agreements.preview.title")}</DialogTitle>
            <DialogDescription>{t("agreements.preview.subtitle")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {(() => {
              const sections = stripLegacySessionFormatsSection(previewInst?.content?.sections);
              const hasServices = sections.some((s: any) => s?.id === "services");
              const showFormats = hasSessionBlock(previewInst?.content);
              return sections.map((s: any, idx: number) => (
                <section key={s.id} lang={documentLanguageOf(previewInst?.content) ?? undefined}>
                  <h2 className="text-base font-semibold text-foreground mb-1">{interpolateText(s.heading, previewVars)}</h2>
                  <div className="text-sm text-foreground whitespace-pre-wrap">{interpolateText(s.body, previewVars)}</div>
                  {showFormats && s.id === "services" && <SessionFormatsBlock data={previewInst?.content ?? {}} documentLanguage={documentLanguageOf(previewInst?.content)} />}
                  {showFormats && !hasServices && idx === sections.length - 1 && <SessionFormatsBlock data={previewInst?.content ?? {}} documentLanguage={documentLanguageOf(previewInst?.content)} />}
                </section>
              ));
            })()}

            {Array.isArray(previewInst?.controls) && previewInst!.controls.length > 0 && (
              <div className="pt-3 border-t border-border space-y-2">
                <div className="text-xs font-medium text-muted-foreground">{t("agreements.preview.controls")}</div>
                {previewInst!.controls.map((c: any) => (
                  <div key={c.id} className="text-sm text-foreground flex items-start gap-2">
                    <span className="mt-0.5">☐</span>
                    <span>{interpolateText(c.label, previewVars)}{c.required ? " *" : ""}</span>
                  </div>
                ))}
              </div>
            )}
            {(!previewInst?.content?.sections || previewInst.content.sections.length === 0) && (
              <p className="text-sm text-muted-foreground">{t("agreements.preview.empty")}</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewInst(null)}>{t("common.close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editInst} onOpenChange={(open) => { if (!open) { setEditInst(null); setEditContent(null); } }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("agreements.edit.title")}</DialogTitle>
            <DialogDescription>{t("agreements.edit.subtitle", { name: clientName })}</DialogDescription>
          </DialogHeader>
          {editContent && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">{t("agreements.edit.docTitle")}</label>
                <Input
                  aria-label={t("agreements.edit.docTitle")}
                  value={editContent.title ?? ""}
                  disabled={isTitleLocked(editContent)}
                  onChange={(e) => setEditContent({ ...editContent, title: e.target.value })}
                />
                {isTitleLocked(editContent) && <p className="text-xs text-muted-foreground">{catalogText.titleLocked}</p>}
              </div>
              {starterIdentity(editContent)?.starterKey === "safety_plan" && (
                <p className="text-xs text-muted-foreground rounded border border-border bg-muted/40 p-2" role="note">{catalogText.safetyDraftNote}</p>
              )}
              {markersBlockingLink(editContent, editInst?.controls).length > 0 && (
                <p className="text-xs text-muted-foreground" role="status" data-testid="draft-markers">
                  {catalogText.markersLeft(markersBlockingLink(editContent, editInst?.controls).length)}
                </p>
              )}
              <div className="space-y-3">
                {(editContent.sections ?? []).map((s: any, idx: number) => (
                  <div key={s.id ?? idx} className="border border-border rounded-md p-3 space-y-2">
                    <Input
                      value={s.heading ?? ""}
                      onChange={(e) => {
                        const copy = { ...editContent, sections: [...editContent.sections] };
                        copy.sections[idx] = { ...copy.sections[idx], heading: e.target.value };
                        setEditContent(copy);
                      }}
                      className="font-semibold"
                    />
                    <Textarea
                      value={s.body ?? ""}
                      onChange={(e) => {
                        const copy = { ...editContent, sections: [...editContent.sections] };
                        copy.sections[idx] = { ...copy.sections[idx], body: e.target.value };
                        setEditContent(copy);
                      }}
                      rows={6}
                    />
                  </div>
                ))}
                {(!editContent.sections || editContent.sections.length === 0) && (
                  <p className="text-sm text-muted-foreground">{t("agreements.preview.empty")}</p>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t("agreements.edit.hint")}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditInst(null); setEditContent(null); }}>{t("common.cancel")}</Button>
            <Button onClick={saveEdit} disabled={savingEdit}>
              {savingEdit ? t("common.loading") : t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      <ConfirmDeleteDialog
        open={!!deleteInst}
        onOpenChange={(open) => !open && setDeleteInst(null)}
        onConfirm={() => deleteInst && deleteInstance(deleteInst)}
        loading={deleting}
        title={t("agreements.delete.title")}
        description={t("agreements.delete.description")}
      />
    </div>
  );
}
