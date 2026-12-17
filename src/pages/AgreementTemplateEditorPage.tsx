import { AppLayout } from "@/components/AppLayout";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, Trash2, Save, Smartphone, Monitor, Maximize2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useServices } from "@/hooks/useData";
import { useCurrency, type CurrencyCode } from "@/hooks/useCurrency";
import { useLanguage } from "@/i18n/LanguageContext";
import { SessionFormatsBlock, stripLegacySessionFormatsSection } from "@/components/SessionFormatsBlock";
import { buildVarMap, interpolateText } from "@/lib/agreementInterpolate";
import { describeError } from "@/lib/errorMessages";
import { hasSessionBlock, starterIdentity, unfinishedMarkers, type DocumentLanguage, type StarterKey } from "@/lib/agreementStarters";
import { DocumentLanguageBadge } from "@/components/agreements/DocumentLanguageBadge";
import { agreementCatalogText } from "@/i18n/agreementCatalogText";


const SUPPORTED_CURRENCIES: CurrencyCode[] = ["EUR", "UAH", "PLN", "USD"];


type Section = { id: string; heading: string; body: string };
type Control = {
  id: string;
  type: "required_checkbox" | "optional_checkbox" | "typed_acknowledgement";
  label: string;
  required: boolean;
};
type SessionFormat = {
  id: string;
  serviceId?: string;
  label: string;
  durationMinutes: number | "";
  price: number | "";
  currency: string;
};
type CycleMode = "specified" | "indefinite" | "hidden";
type Content = {
  title: string;
  sections: Section[];
  sessionFormats?: SessionFormat[];
  cycleMode?: CycleMode;
  cycleLength?: number | "";
  frequency?: string;
  /** Starter identity (AGR-06): kept through every save and new draft, never edited here. */
  starterKey?: StarterKey;
  documentLanguage?: DocumentLanguage;
};


const AVAILABLE_VARIABLES = [
  "{{client.first_name}}",
  "{{client.last_name}}",
  "{{client.email}}",
  "{{therapist.business_name}}",
  "{{therapist.full_name}}",
  "{{today}}",
  "{{therapist.email}}",
  "{{therapist.phone}}",
  "{{therapist.address}}",
  "{{therapist.registration}}",
  "{{client.phone}}",
];

function uid() { return Math.random().toString(36).slice(2, 10); }

export default function AgreementTemplateEditorPage() {
  const { versionId } = useParams<{ versionId: string }>();
  const navigate = useNavigate();
  const { t, lang } = useLanguage();
  const catalogText = agreementCatalogText(lang);
  const { data: services = [] } = useServices();
  const { code: profileCurrency } = useCurrency();
  const newFormatRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"draft" | "active" | "archived">("draft");
  const [versionNumber, setVersionNumber] = useState(1);
  const [templateId, setTemplateId] = useState<string>("");
  const [content, setContent] = useState<Content>({ title: "", sections: [], sessionFormats: [], cycleMode: "specified", cycleLength: "", frequency: "" });
  const [controls, setControls] = useState<Control[]>([]);
  const [preview, setPreview] = useState<"desktop" | "mobile">("desktop");
  const [expand, setExpand] = useState<{
    title: string;
    value: string;
    multiline: boolean;
    onSave: (v: string) => void;
  } | null>(null);
  const [expandDraft, setExpandDraft] = useState("");
  const [therapistProfile, setTherapistProfile] = useState<{ full_name: string; business_name: string; email?: string; phone?: string; address?: string; registration?: string }>({ full_name: "", business_name: "" });

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u?.user?.id;
      if (!uid) return;
      const { data: prof } = await supabase.from("profiles").select("full_name, business_name, business_id, business_address, phone, public_email").eq("user_id", uid).maybeSingle();
      if (prof) setTherapistProfile({ full_name: (prof as any).full_name || "", business_name: (prof as any).business_name || "", email: (prof as any).public_email || u?.user?.email || "", phone: (prof as any).phone || "", address: (prof as any).business_address || "", registration: [(prof as any).business_name, (prof as any).business_id].filter(Boolean).join(", ") });
    })();
  }, []);

  const previewVars = useMemo(() => buildVarMap({
    therapistFullName: therapistProfile.full_name,
    therapistBusinessName: therapistProfile.business_name,
    language: content.documentLanguage,
    therapistEmail: therapistProfile.email, therapistPhone: therapistProfile.phone, therapistAddress: therapistProfile.address, therapistRegistration: therapistProfile.registration,
  }), [therapistProfile, content.documentLanguage]);
  const showSessionBlock = hasSessionBlock(content);
  const markerCount = useMemo(() => (starterIdentity(content) ? unfinishedMarkers(content, controls).length : 0), [content, controls]);


  function openExpand(opts: { title: string; value: string; multiline?: boolean; onSave: (v: string) => void }) {
    setExpand({ title: opts.title, value: opts.value, multiline: opts.multiline ?? true, onSave: opts.onSave });
    setExpandDraft(opts.value);
  }
  const ExpandBtn = ({ onClick }: { onClick: () => void }) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-8 w-8 shrink-0"
      title="Expand editor"
      onClick={onClick}
    >
      <Maximize2 className="w-4 h-4" />
    </Button>
  );

  const readOnly = status !== "draft";

  useEffect(() => {
    (async () => {
      if (!versionId) return;
      const { data, error } = await supabase
        .from("agreement_template_versions")
        .select("*")
        .eq("id", versionId)
        .maybeSingle();
      if (error || !data) {
        toast({ title: t("common.error"), description: describeError(error, "errors.agreements.templateNotFound"), variant: "destructive" });
        navigate("/settings/agreements");
        return;
      }
      setStatus(data.status as any);
      setVersionNumber(data.version_number);
      setTemplateId(data.template_id);
      const c = (data.content as any) || {};
      const rawSections = stripLegacySessionFormatsSection(Array.isArray(c.sections) ? c.sections : []);
      const rawFormats = Array.isArray(c.sessionFormats) ? c.sessionFormats : [];
      const rawCycleMode: CycleMode =
        c.cycleMode === "specified" || c.cycleMode === "indefinite" || c.cycleMode === "hidden"
          ? c.cycleMode
          : (typeof c.cycleLength === "number" && c.cycleLength > 0 ? "specified" : "hidden");
      setContent({
        title: typeof c.title === "string" ? c.title : "",
        sections: rawSections.map((s: any) => ({
          id: s.id ?? uid(),
          heading: s.heading ?? "",
          body: s.body ?? "",
        })),
        sessionFormats: rawFormats.map((f: any) => ({
          id: f.id ?? uid(),
          serviceId: typeof f.serviceId === "string" ? f.serviceId : "",
          label: f.label ?? "",
          durationMinutes: typeof f.durationMinutes === "number" ? f.durationMinutes : "",
          price: typeof f.price === "number" ? f.price : "",
          currency: typeof f.currency === "string" ? f.currency : "",
        })),
        cycleMode: rawCycleMode,
        cycleLength: typeof c.cycleLength === "number" ? c.cycleLength : "",
        frequency: typeof c.frequency === "string" ? c.frequency : "",
        ...(starterIdentity(c) ?? {}),
      });

      const rawCtrls = Array.isArray(data.controls) ? (data.controls as any[]) : [];
      setControls(
        rawCtrls.map((x: any) => ({
          id: x.id ?? uid(),
          type: x.type ?? "required_checkbox",
          label: x.label ?? "",
          required: x.required ?? x.type === "required_checkbox",
        })),
      );
      setLoading(false);
    })();
  }, [versionId, navigate]);

  const validationErrors = useMemo(() => {
    const errs: string[] = [];
    if (!content.title.trim()) errs.push(t("ae.err.title"));
    if (content.sections.length === 0) errs.push(t("ae.err.addSection"));
    content.sections.forEach((s, i) => {
      if (!s.heading.trim() && !s.body.trim())
        errs.push(t("ae.err.sectionEmpty", { n: String(i + 1) }));
    });
    controls.forEach((c, i) => {
      if (!c.label.trim()) errs.push(t("ae.err.controlLabel", { n: String(i + 1) }));
    });
    const requiredAcks = controls.filter(
      (c) => c.type === "required_checkbox" || c.type === "typed_acknowledgement",
    );
    if (requiredAcks.length === 0)
      errs.push(t("ae.err.needAck"));
    return errs;
  }, [content, controls, t]);

  async function save() {
    if (!versionId || readOnly) return;
    setSaving(true);
    const { error } = await supabase
      .from("agreement_template_versions")
      .update({ content: content as any, controls: controls as any })
      .eq("id", versionId);
    setSaving(false);
    if (error) toast({ title: t("ae.saveFailed"), description: describeError(error.message), variant: "destructive" });
    else toast({ title: t("ae.draftSaved") });
  }

  async function activate() {
    if (!versionId || validationErrors.length) return;
    await save();
    await supabase
      .from("agreement_template_versions")
      .update({ status: "archived" })
      .eq("template_id", templateId)
      .eq("status", "active");
    const { error } = await supabase
      .from("agreement_template_versions")
      .update({ status: "active", activated_at: new Date().toISOString() })
      .eq("id", versionId);
    if (error) toast({ title: t("common.error"), description: describeError(error, "errors.agreements.activateFailed"), variant: "destructive" });
    else {
      toast({ title: `Version ${versionNumber} activated` });
      navigate("/settings/agreements");
    }
  }

  async function editAsNewDraft() {
    if (!templateId) return;
    setSaving(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (!uid) throw new Error("Not signed in");
      const { data: siblings } = await supabase
        .from("agreement_template_versions")
        .select("version_number")
        .eq("template_id", templateId);
      const nextNum = Math.max(0, ...(siblings ?? []).map((s: any) => s.version_number)) + 1;
      const { data: created, error } = await supabase
        .from("agreement_template_versions")
        .insert({
          template_id: templateId,
          user_id: uid,
          version_number: nextNum,
          status: "draft",
          content: content as any,
          controls: controls as any,
        })
        .select()
        .single();
      if (error) throw error;
      toast({ title: `Draft v${nextNum} created` });
      if (created) navigate(`/settings/agreements/version/${created.id}`);
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e, "errors.agreements.draftFailed"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  function addSection() {
    setContent((c) => ({ ...c, sections: [...c.sections, { id: uid(), heading: "", body: "" }] }));
  }
  function updateSection(id: string, patch: Partial<Section>) {
    setContent((c) => ({ ...c, sections: c.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  }
  function removeSection(id: string) {
    setContent((c) => ({ ...c, sections: c.sections.filter((s) => s.id !== id) }));
  }

  function addFormat() {
    try {
      const newId = uid();
      newFormatRef.current = newId;
      setContent((c) => ({
        ...c,
        sessionFormats: [
          ...(c.sessionFormats ?? []),
          { id: newId, serviceId: "", label: "", durationMinutes: "", price: "", currency: "" },
        ],
      }));
    } catch {
      toast({ title: t("af.addFail"), variant: "destructive" });
    }
  }
  function selectServiceForFormat(id: string, serviceId: string) {
    const svc = services.find((s: any) => s.id === serviceId);
    if (!svc) {
      updateFormat(id, { serviceId: "", label: "", durationMinutes: "", price: "", currency: "" });
      return;
    }
    const hasPrice = svc.price !== null && svc.price !== undefined && Number(svc.price) > 0;
    updateFormat(id, {
      serviceId: svc.id,
      label: svc.name,
      durationMinutes: Number(svc.duration_minutes) || "",
      price: hasPrice ? Number(svc.price) : "",
      currency: hasPrice ? profileCurrency : "",
    });
  }
  function updateFormat(id: string, patch: Partial<SessionFormat>) {
    setContent((c) => ({
      ...c,
      sessionFormats: (c.sessionFormats ?? []).map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  }
  function removeFormat(id: string) {
    const fmt = (content.sessionFormats ?? []).find((f) => f.id === id);
    const hasData = !!fmt && (fmt.label || fmt.serviceId || fmt.durationMinutes !== "" || fmt.price !== "");
    if (hasData && !window.confirm(t("af.confirmDelete"))) return;
    setContent((c) => ({ ...c, sessionFormats: (c.sessionFormats ?? []).filter((f) => f.id !== id) }));
  }

  function addControl() {
    setControls((cs) => [
      ...cs,
      { id: uid(), type: "required_checkbox", label: "", required: true },
    ]);
  }
  function updateControl(id: string, patch: Partial<Control>) {
    setControls((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }
  function removeControl(id: string) {
    setControls((cs) => cs.filter((c) => c.id !== id));
  }

  if (loading) return <AppLayout><div className="p-6 text-sm text-muted-foreground">Loading…</div></AppLayout>;

  return (
    <AppLayout>
      <div className="space-y-6 max-w-6xl">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" onClick={() => navigate("/settings/agreements")}>
              <ArrowLeft className="w-4 h-4 mr-1" /> Back
            </Button>
            <h1 className="text-2xl font-bold text-foreground">
              Version {versionNumber}
            </h1>
            <Badge variant={status === "active" ? "default" : status === "draft" ? "secondary" : "outline"}>
              {status}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPreview(preview === "desktop" ? "mobile" : "desktop")}>
              {preview === "desktop" ? <Smartphone className="w-4 h-4 mr-1" /> : <Monitor className="w-4 h-4 mr-1" />}
              {preview === "desktop" ? "Mobile preview" : "Desktop preview"}
            </Button>
            {readOnly && status === "active" && (
              <Button onClick={editAsNewDraft} disabled={saving}>
                <Save className="w-4 h-4 mr-1" /> Edit (new draft)
              </Button>
            )}
            {!readOnly && (
              <>
                <Button variant="outline" onClick={save} disabled={saving}>
                  <Save className="w-4 h-4 mr-1" /> Save draft
                </Button>
                <Button onClick={activate} disabled={validationErrors.length > 0}>
                  Activate
                </Button>
              </>
            )}
          </div>
        </div>

        {readOnly && (
          <div className="text-sm text-muted-foreground">
            {status === "active"
              ? "This version is active. Click \"Edit (new draft)\" to create an editable copy; activating it will replace the current active version."
              : "This version is archived and cannot be edited."}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Editor */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex flex-wrap items-center gap-2">
                  {t("ae.content")}
                  {content.documentLanguage && <DocumentLanguageBadge language={content.documentLanguage} label={catalogText.documentLanguage} />}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {content.starterKey === "safety_plan" && (
                  <p className="text-xs text-muted-foreground rounded border border-border bg-muted/40 p-2" role="note">{catalogText.safetyTemplateNote}</p>
                )}
                {markerCount > 0 && (
                  <p className="text-xs text-muted-foreground" role="note" data-testid="editor-markers">{catalogText.editorMarkers(markerCount)}</p>
                )}
                <div>
                  <Label>{t("ae.title")}</Label>
                  <div className="flex gap-1">
                    <Input
                      value={content.title}
                      disabled={readOnly}
                      onChange={(e) => setContent({ ...content, title: e.target.value })}
                    />
                    <ExpandBtn onClick={() => openExpand({
                      title: t("ae.title"),
                      value: content.title,
                      multiline: false,
                      onSave: (v) => setContent({ ...content, title: v }),
                    })} />
                  </div>
                </div>
                {content.sections.map((s, idx) => (
                  <div key={s.id}>
                    <div className="rounded border border-border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">{t("ae.section", { n: String(idx + 1) })}</span>
                        {!readOnly && (
                          <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => removeSection(s.id)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <Input
                          placeholder={t("ae.heading")}
                          value={s.heading}
                          disabled={readOnly}
                          onChange={(e) => updateSection(s.id, { heading: e.target.value })}
                        />
                        <ExpandBtn onClick={() => openExpand({
                          title: t("ae.sectionHeading", { n: String(idx + 1) }),
                          value: s.heading,
                          multiline: false,
                          onSave: (v) => updateSection(s.id, { heading: v }),
                        })} />
                      </div>
                      <div className="flex gap-1 items-start">
                        <Textarea
                          placeholder={t("ae.bodyPlaceholder")}
                          rows={5}
                          value={s.body}
                          disabled={readOnly}
                          onChange={(e) => updateSection(s.id, { body: e.target.value })}
                        />
                        <ExpandBtn onClick={() => openExpand({
                          title: t("ae.sectionBody", { n: String(idx + 1) }),
                          value: s.body,
                          multiline: true,
                          onSave: (v) => updateSection(s.id, { body: v }),
                        })} />
                      </div>
                    </div>
                    {idx === 0 && showSessionBlock && (
                      <Card className="mt-6">
                        <CardHeader><CardTitle className="text-base">{t("af.title")}</CardTitle></CardHeader>
                        <CardContent className="space-y-4">
                          <p className="text-xs text-muted-foreground">{t("af.description")}</p>
                          {services.length === 0 && (
                            <p className="text-xs text-muted-foreground italic">{t("af.noServices")}</p>
                          )}
                          {(content.sessionFormats ?? []).map((f, fi) => (
                            <div
                              key={f.id}
                              ref={(el) => {
                                if (el && newFormatRef.current === f.id) {
                                  el.scrollIntoView({ behavior: "smooth", block: "nearest" });
                                  const input = el.querySelector<HTMLElement>("[data-format-focus]");
                                  input?.focus();
                                  newFormatRef.current = null;
                                }
                              }}
                              className="rounded border border-border p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs text-muted-foreground">{t("af.format")} {fi + 1}</span>
                                {!readOnly && (
                                  <Button variant="ghost" size="icon" onClick={() => removeFormat(f.id)} aria-label={t("af.remove")}>
                                    <Trash2 className="w-4 h-4" />
                                  </Button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                                <div className="md:col-span-5 min-w-0">
                                  <Label className="text-xs">{t("af.label")}</Label>
                                  <Select
                                    value={f.serviceId || ""}
                                    disabled={readOnly || services.length === 0}
                                    onValueChange={(v) => selectServiceForFormat(f.id, v)}
                                  >
                                    <SelectTrigger data-format-focus aria-label={t("af.selectService")}>
                                      <SelectValue placeholder={t("af.selectService")}>
                                        {f.label || undefined}
                                      </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                      {services.map((s: any) => (
                                        <SelectItem key={s.id} value={s.id}>
                                          {s.name}{s.duration_minutes ? ` · ${s.duration_minutes} ${t("common.min")}` : ""}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="md:col-span-2 min-w-0">
                                  <Label className="text-xs">{t("af.duration")}</Label>
                                  <Input
                                    type="number"
                                    min={1}
                                    step={5}
                                    value={f.durationMinutes}
                                    disabled={readOnly}
                                    onChange={(e) => updateFormat(f.id, { durationMinutes: e.target.value === "" ? "" : Math.max(1, Math.floor(Number(e.target.value))) })}
                                  />
                                </div>
                                <div className="md:col-span-3 min-w-0">
                                  <Label className="text-xs">{t("af.price")}</Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    inputMode="decimal"
                                    value={f.price}
                                    disabled={readOnly}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      if (v === "") {
                                        updateFormat(f.id, { price: "", currency: "" });
                                      } else {
                                        updateFormat(f.id, { price: Number(v), currency: f.currency || profileCurrency });
                                      }
                                    }}
                                  />
                                </div>
                                <div className="md:col-span-2 min-w-0">
                                  <Label className="text-xs">{t("af.currency")}</Label>
                                  <Select
                                    value={f.currency || ""}
                                    disabled={readOnly || f.price === "" || f.price === null}
                                    onValueChange={(v) => updateFormat(f.id, { currency: v })}
                                  >
                                    <SelectTrigger aria-label={t("af.selectCurrency")}>
                                      <SelectValue placeholder={t("af.selectCurrency")} />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {SUPPORTED_CURRENCIES.map((c) => (
                                        <SelectItem key={c} value={c}>{c}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            </div>
                          ))}
                          {!readOnly && (
                            <Button variant="outline" size="sm" onClick={addFormat}>
                              <Plus className="w-4 h-4 mr-1" /> {t("af.add")}
                            </Button>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                            <div className="space-y-2">
                              <Label className="text-xs">{t("af.cycleLength")}</Label>
                              <Select
                                value={content.cycleMode ?? "specified"}
                                disabled={readOnly}
                                onValueChange={(v: CycleMode) =>
                                  setContent((c) => ({
                                    ...c,
                                    cycleMode: v,
                                    cycleLength: v === "specified" ? (c.cycleLength || "") : "",
                                  }))
                                }
                              >
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="specified">{t("af.cycleModeSpecified")}</SelectItem>
                                  <SelectItem value="indefinite">{t("af.cycleModeIndefinite")}</SelectItem>
                                  <SelectItem value="hidden">{t("af.cycleModeHidden")}</SelectItem>
                                </SelectContent>
                              </Select>
                              {(content.cycleMode ?? "specified") === "specified" && (
                                <Input
                                  type="number"
                                  min={1}
                                  step={1}
                                  placeholder="20"
                                  value={content.cycleLength ?? ""}
                                  disabled={readOnly}
                                  onChange={(e) => setContent({ ...content, cycleLength: e.target.value === "" ? "" : Math.max(1, Math.floor(Number(e.target.value))) })}
                                />
                              )}
                            </div>
                            <div>
                              <Label className="text-xs">{t("af.frequency")}</Label>
                              <Input
                                placeholder={t("af.frequencyPlaceholder")}
                                value={content.frequency ?? ""}
                                disabled={readOnly}
                                onChange={(e) => setContent({ ...content, frequency: e.target.value })}
                              />
                            </div>
                          </div>

                        </CardContent>
                      </Card>
                    )}
                  </div>
                ))}
                {!readOnly && (
                  <Button variant="outline" size="sm" onClick={addSection}>
                    <Plus className="w-4 h-4 mr-1" /> {t("ae.addSection")}
                  </Button>
                )}
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium">{t("ae.variables")}</span>{" "}
                  {AVAILABLE_VARIABLES.map((v) => (
                    <code key={v} className="mr-1 px-1 py-0.5 bg-muted rounded">{v}</code>
                  ))}
                </div>
              </CardContent>
            </Card>




            <Card>
              <CardHeader><CardTitle className="text-base">{t("ac.controls")}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {controls.map((c, i) => (
                  <div key={c.id} className="rounded border border-border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{t("ac.control", { n: String(i + 1) })}</span>
                      {!readOnly && (
                        <Button variant="ghost" size="icon" aria-label={t("ac.remove")} onClick={() => removeControl(c.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )}
                    </div>
                    <Select
                      value={c.type}
                      disabled={readOnly}
                      onValueChange={(val: any) =>
                        updateControl(c.id, {
                          type: val,
                          required: val === "optional_checkbox" ? false : true,
                        })
                      }
                    >
                      <SelectTrigger aria-label={t("ac.typeLabel")}><SelectValue>{t(`ac.type.${c.type}`)}</SelectValue></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="required_checkbox">{t("ac.type.required_checkbox")}</SelectItem>
                        <SelectItem value="optional_checkbox">{t("ac.type.optional_checkbox")}</SelectItem>
                        <SelectItem value="typed_acknowledgement">{t("ac.type.typed_acknowledgement")}</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex gap-1 items-start">
                      <Textarea
                        placeholder={t("ac.labelPlaceholder")}
                        rows={2}
                        value={c.label}
                        disabled={readOnly}
                        onChange={(e) => updateControl(c.id, { label: e.target.value })}
                      />
                      <ExpandBtn onClick={() => openExpand({
                        title: t("ac.labelTitle", { n: String(i + 1) }),
                        value: c.label,
                        multiline: true,
                        onSave: (v) => updateControl(c.id, { label: v }),
                      })} />
                    </div>
                    {c.type === "optional_checkbox" && (
                      <div className="flex items-center gap-2 text-sm">
                        <Switch
                          checked={c.required}
                          disabled={readOnly}
                          onCheckedChange={(v) => updateControl(c.id, { required: v })}
                        />
                        <span className="text-muted-foreground">{t("ac.markRequired")}</span>
                      </div>
                    )}
                  </div>
                ))}
                {!readOnly && (
                  <Button variant="outline" size="sm" onClick={addControl}>
                    <Plus className="w-4 h-4 mr-1" /> {t("ac.addControl")}
                  </Button>
                )}
              </CardContent>
            </Card>

            {!readOnly && validationErrors.length > 0 && (
              <Card>
                <CardHeader><CardTitle className="text-base text-destructive">{t("ae.toActivate")}</CardTitle></CardHeader>
                <CardContent>
                  <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
                    {validationErrors.map((e) => <li key={e}>{e}</li>)}
                  </ul>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Preview */}
          <div>
            <Card>
              <CardHeader><CardTitle className="text-base">{t("ae.preview")} ({preview})</CardTitle></CardHeader>
              <CardContent>
                <div
                  lang={content.documentLanguage}
                  className={
                    "mx-auto border border-border rounded bg-background p-4 overflow-auto " +
                    (preview === "mobile" ? "max-w-[380px]" : "w-full")
                  }
                  style={{ minHeight: 400 }}
                >
                  <h2 className="text-xl font-semibold mb-3">{interpolateText(content.title, previewVars) || t("ae.untitled")}</h2>
                  {(() => {
                    const hasServices = content.sections.some((s) => s.id === "services");
                    return content.sections.map((s) => (
                      <section key={s.id} className="mb-4">
                        {s.heading && <h3 className="font-medium mb-1">{interpolateText(s.heading, previewVars)}</h3>}
                        <p className="text-sm text-foreground whitespace-pre-wrap">{interpolateText(s.body, previewVars)}</p>
                        {showSessionBlock && s.id === "services" && (
                          <SessionFormatsBlock data={content} documentLanguage={content.documentLanguage} />
                        )}
                        {showSessionBlock && !hasServices && s === content.sections[content.sections.length - 1] && (
                          <SessionFormatsBlock data={content} documentLanguage={content.documentLanguage} />
                        )}
                      </section>
                    ));
                  })()}

                  {controls.length > 0 && (
                    <div className="mt-6 border-t border-border pt-4 space-y-3">
                      {controls.map((c) => (
                        <label key={c.id} className="flex items-start gap-2 text-sm">
                          {c.type === "typed_acknowledgement" ? (
                            <div className="w-full">
                              <div className="mb-1">
                                {c.label}
                                {c.required && <span className="text-destructive"> *</span>}
                              </div>
                              <Input placeholder={t("ac.typeToAcknowledge")} disabled />
                            </div>
                          ) : (
                            <>
                              <input type="checkbox" disabled className="mt-1" />
                              <span>
                                {c.label}
                                {c.required && <span className="text-destructive"> *</span>}
                              </span>
                            </>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Dialog open={!!expand} onOpenChange={(o) => !o && setExpand(null)}>
        <DialogContent className="max-w-4xl w-[95vw]">
          <DialogHeader>
            <DialogTitle>{expand?.title}</DialogTitle>
          </DialogHeader>
          {expand?.multiline ? (
            <Textarea
              value={expandDraft}
              onChange={(e) => setExpandDraft(e.target.value)}
              className="min-h-[60vh] font-mono text-sm"
              autoFocus
            />
          ) : (
            <Input
              value={expandDraft}
              onChange={(e) => setExpandDraft(e.target.value)}
              className="text-base"
              autoFocus
            />
          )}
          <div className="text-xs text-muted-foreground">
            Variables: {AVAILABLE_VARIABLES.map((v) => (
              <code key={v} className="mr-1 px-1 py-0.5 bg-muted rounded">{v}</code>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExpand(null)}>Cancel</Button>
            <Button
              onClick={() => {
                expand?.onSave(expandDraft);
                setExpand(null);
              }}
              disabled={readOnly}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
