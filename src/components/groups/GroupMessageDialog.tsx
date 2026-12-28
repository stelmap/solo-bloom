import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Mail } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n/LanguageContext";
import { groupsText } from "@/i18n/groupsExtra";
import { groupHistoryText } from "@/i18n/groupHistoryText";
import { RichTextEditor, richTextContentClass } from "@/components/RichTextEditor";
import { sanitizeProfileHtml } from "@/lib/richText";
import { canSendMessage, chosenRecipientIds, messageRecipients } from "@/lib/groupMessage";
import { cn } from "@/lib/utils";

type Result = { total: number; sent: number; suppressed: number; failed: number; noEmail: number; results?: { clientId: string; result: string }[] };

/** "Write to participants": recipients come only from the active members of this group. */
export function GroupMessageDialog({ group, members, open, onOpenChange }: { group: { id: string; name: string }; members: any[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { lang } = useLanguage();
  const g = groupsText(lang);
  const h = groupHistoryText(lang);
  const qc = useQueryClient();
  const { reachable, unreachable } = useMemo(() => messageRecipients(members, group.id), [members, group.id]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState("");
  const [link, setLink] = useState("");
  const [preview, setPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [nonce, setNonce] = useState(() => crypto.randomUUID());
  const [editorKey, setEditorKey] = useState(0);

  // Each opening starts with all reachable members of the current group and a new send key.
  useEffect(() => {
    if (!open) return;
    setSelected(new Set(reachable.map(m => m.client_id)));
    setPreview(false); setConfirming(false); setError(null); setResult(null); setNonce(crypto.randomUUID());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group.id]);

  const ids = chosenRecipientIds(reachable, selected);
  const allSelected = reachable.length > 0 && ids.length === reachable.length;
  const linkOk = !link.trim() || /^https:\/\/\S+$/i.test(link.trim());
  const ready = canSendMessage(subject, html, ids.length, linkOk);
  const n = (t: string, v: number, m?: number) => t.replace("{n}", String(v)).replace("{m}", String(m ?? ""));
  const toggle = (id: string, on: boolean) => setSelected(s => { const next = new Set(s); on ? next.add(id) : next.delete(id); return next; });

  const send = async () => {
    if (!ready || sending) return;
    setSending(true); setError(null);
    try {
      const { data, error: err } = await supabase.functions.invoke("send-group-email", {
        body: { kind: "group_message", groupId: group.id, nonce, subject: subject.trim(), html, link: link.trim() || undefined, recipients: allSelected ? "all" : ids, language: lang },
      });
      if (err) {
        let code = "";
        try { code = (await (err as any).context?.clone?.().json())?.error ?? ""; } catch { /* no readable body */ }
        setError(code === "invalid_kind" ? h.notReleased : code === "no_recipients" ? h.noRecipients : h.sendError);
        return;
      }
      if (!data || typeof data.total !== "number" || typeof data.sent !== "number") { setError(h.sendError); return; }
      setResult(data as Result);
      qc.invalidateQueries({ queryKey: ["group-registration-events"] });
      if (data.failed === 0) { setSubject(""); setHtml(""); setLink(""); setEditorKey(k => k + 1); }
    } catch { setError(h.sendError); }
    finally { setSending(false); setConfirming(false); }
  };
  const selectFailed = () => {
    const failed = new Set((result?.results ?? []).filter(r => r.result === "failed").map(r => r.clientId));
    setSelected(failed); setResult(null);
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!sending) onOpenChange(o); }}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-[860px] sm:max-w-[860px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Mail className="h-4 w-4" />{g.sendMessage}</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">{group.name}</DialogDescription>
        </DialogHeader>
        {result ? (
          <div className="space-y-3" role="status">
            <h3 className="font-semibold">{h.resTitle}</h3>
            <ul className="text-sm space-y-1">
              <li>{n(h.resSent, result.sent)}</li>
              {result.suppressed > 0 && <li className="text-destructive">{n(h.resSuppressed, result.suppressed)}</li>}
              {result.failed > 0 && <li className="text-destructive">{n(h.resFailed, result.failed)}</li>}
              {result.noEmail > 0 && <li>{n(h.resNoEmail, result.noEmail)}</li>}
            </ul>
            <p className="text-xs text-muted-foreground">{h.acceptedHint}</p>
            <div className="flex flex-wrap gap-2 justify-end">
              {result.failed > 0 && <Button variant="outline" onClick={selectFailed}>{h.retryFailed}</Button>}
              <Button onClick={() => onOpenChange(false)}>{h.close}</Button>
            </div>
          </div>
        ) : reachable.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">{h.noRecipients}</p>
        ) : (
          <div className="space-y-4 min-w-0">
            <fieldset className="space-y-2 min-w-0" disabled={sending || preview}>
              <legend className="text-sm font-medium">{h.recipients}</legend>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={allSelected} onCheckedChange={v => setSelected(v ? new Set(reachable.map(m => m.client_id)) : new Set())} />{h.all}
              </label>
              <div className="max-h-36 overflow-y-auto rounded-md border border-border divide-y divide-border">
                {reachable.map(m => (
                  <label key={m.client_id} className="flex items-center gap-2 px-3 py-1.5 text-sm min-w-0">
                    <Checkbox checked={selected.has(m.client_id)} onCheckedChange={v => toggle(m.client_id, !!v)} />
                    <span className="truncate">{m.clients?.name}</span>
                    <span className="ml-auto truncate text-xs text-muted-foreground">{m.clients?.email}</span>
                  </label>
                ))}
                {unreachable.map(m => (
                  <div key={m.client_id} className="flex items-center gap-2 px-3 py-1.5 text-sm text-muted-foreground min-w-0">
                    <Checkbox disabled checked={false} aria-label={m.clients?.name ?? ""} />
                    <span className="truncate">{m.clients?.name}</span>
                    <span className="ml-auto text-xs">{h.noEmail}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm" aria-live="polite">{n(h.count, ids.length, reachable.length)}</p>
            </fieldset>

            {preview ? (
              <div className="rounded-md border border-border p-4 space-y-2 min-w-0">
                <p className="text-xs text-muted-foreground">{h.subject}</p>
                <p className="font-semibold [overflow-wrap:anywhere]">{subject.trim()} — {group.name}</p>
                <div className={cn(richTextContentClass, "[overflow-wrap:anywhere]")} dangerouslySetInnerHTML={{ __html: sanitizeProfileHtml(html) }} />
                {link.trim() && linkOk && <p className="text-sm text-primary break-all">{link.trim()}</p>}
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="group-msg-subject">{g.subject}</Label>
                  <Input id="group-msg-subject" maxLength={150} value={subject} placeholder={h.subjectPh} onChange={e => setSubject(e.target.value)} disabled={sending} />
                </div>
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Label>{h.bodyLabel}</Label>
                    <Button type="button" variant="outline" size="sm" disabled={sending} onClick={() => { setHtml(h.template); setEditorKey(k => k + 1); }}>{h.insertTemplate}</Button>
                  </div>
                  <RichTextEditor key={editorKey} value={html} onChange={setHtml} placeholder={h.bodyPh} allowLinks minHeight="220px" disabled={sending} />
                  <p className="text-xs text-muted-foreground">{h.hint}</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="group-msg-link">{g.materialLink}</Label>
                  <Input id="group-msg-link" value={link} onChange={e => setLink(e.target.value)} placeholder="https://" disabled={sending} aria-invalid={!linkOk} />
                  {!linkOk && <p className="text-xs text-destructive">https://</p>}
                </div>
              </>
            )}

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {confirming ? (
              <div className="rounded-md border border-primary/40 bg-primary/5 p-3 flex flex-wrap items-center gap-2 justify-between" role="alertdialog" aria-label={n(h.confirmTitle, ids.length)}>
                <p className="text-sm font-medium">{n(h.confirmTitle, ids.length)}</p>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={sending} onClick={() => setConfirming(false)}>{h.cancel}</Button>
                  <Button size="sm" disabled={sending || !ready} onClick={send}>{sending ? h.sending : h.confirm}</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 justify-end">
                <Button variant="outline" disabled={!subject.trim() && !html} onClick={() => setPreview(p => !p)}>{preview ? h.edit : h.preview}</Button>
                <Button disabled={!ready} onClick={() => setConfirming(true)}>{n(h.sendTo, ids.length)}</Button>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
