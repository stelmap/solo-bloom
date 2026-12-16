import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays, CheckCircle2, Loader2, RefreshCw, X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useLanguage } from "@/i18n/LanguageContext";
import { googleCalendarText } from "@/i18n/googleCalendarText";
import { connectGoogleCalendar, googleCalendarAction, GOOGLE_STATUS_KEY, useGoogleCalendarStatus } from "@/hooks/useGoogleCalendar";

const LOCALES: Record<string, string> = { uk: "uk-UA", en: "en-GB", ru: "ru-RU", pl: "pl-PL", fr: "fr-FR", de: "de-DE" };

export function GoogleCalendarCard() {
  const { lang } = useLanguage();
  const T = googleCalendarText(lang as string);
  const locale = LOCALES[lang as string] ?? "en-GB";
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useGoogleCalendarStatus();
  const [busy, setBusy] = useState<null | "connect" | "save" | "sync" | "disconnect">(null);
  const [destination, setDestination] = useState<string>("");
  const [availability, setAvailability] = useState<string[]>([]);
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    if (!data?.connected) return;
    setDestination(data.destinationCalendarId ?? "");
    setAvailability(data.availabilityCalendarIds ?? []);
    setEnabled(data.isEnabled ?? true);
  }, [data?.connected, data?.destinationCalendarId, data?.availabilityCalendarIds, data?.isEnabled]);

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: [GOOGLE_STATUS_KEY] }),
      qc.invalidateQueries({ queryKey: ["google-calendar-connection"] }),
      qc.invalidateQueries({ queryKey: ["google-calendar-blocks"] }),
    ]);
  };

  const onConnect = async (wasConnected: boolean) => {
    setBusy("connect");
    try {
      await connectGoogleCalendar();
      await refreshAll();
      toast.success(wasConnected ? T.reconnected : T.connectedToast);
    } catch (e) {
      const reason = (e as Error).message;
      if (reason === "popup_blocked") toast.error(T.popupBlocked);
      else if (reason !== "closed") toast.error(T.connectFailed);
    } finally { setBusy(null); }
  };

  const onSave = async () => {
    setBusy("save");
    try {
      await googleCalendarAction({ action: "settings", destinationCalendarId: destination || null, availabilityCalendarIds: availability, isEnabled: enabled });
      await refreshAll();
      toast.success(T.saved);
    } catch { toast.error(T.syncFailed); await refreshAll(); }
    finally { setBusy(null); }
  };

  const onSync = async () => {
    setBusy("sync");
    try {
      const res = await googleCalendarAction<{ result: { ok: boolean } }>({ action: "sync" });
      await refreshAll();
      if (res.result?.ok) toast.success(T.synced); else toast.error(T.syncFailed);
    } catch { toast.error(T.syncFailed); }
    finally { setBusy(null); }
  };

  const onDisconnect = async () => {
    setBusy("disconnect");
    try {
      await googleCalendarAction({ action: "disconnect" });
      await refreshAll();
      toast.success(T.disconnected);
    } catch { toast.error(T.syncFailed); }
    finally { setBusy(null); }
  };

  const dismissIssue = async (id: string) => {
    await googleCalendarAction({ action: "resolveIssue", id }).catch(() => {});
    await qc.invalidateQueries({ queryKey: [GOOGLE_STATUS_KEY] });
  };

  const calendars = data?.calendars ?? [];
  const dirty = useMemo(() => {
    if (!data?.connected) return false;
    const a = [...availability].sort().join("|");
    const b = [...(data.availabilityCalendarIds ?? [])].sort().join("|");
    return destination !== (data.destinationCalendarId ?? "") || a !== b || enabled !== (data.isEnabled ?? true);
  }, [data, destination, availability, enabled]);

  const fmt = (iso: string, wall = false) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", ...(wall ? { timeZone: "UTC" } : {}) }).format(new Date(iso));

  const issueText = (kind: string) =>
    kind === "external_overlap" ? T.issueOverlap : kind === "managed_event_changed" ? T.issueChanged : kind === "managed_event_deleted" ? T.issueDeleted : T.issueExport;

  const statusLabel = !data?.connected ? "" : data.reconnectRequired ? T.reconnectHint
    : !data.isEnabled ? T.statusPaused
    : !data.destinationCalendarId && !(data.availabilityCalendarIds?.length) ? T.statusSetup
    : data.hasError ? T.statusError
    : (data.pending ?? 0) > 0 ? T.statusPending.replace("{n}", String(data.pending))
    : T.statusOk;
  const statusBad = !!data?.connected && (data.reconnectRequired || data.hasError);

  return (
    <Card data-testid="google-calendar-card">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2 flex-wrap">
          <CalendarDays className="w-4 h-4" /> {T.title}
          {data?.connected && !data.reconnectRequired && <Badge variant="secondary" className="gap-1"><CheckCircle2 className="w-3 h-3" /> {T.connected}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground max-w-2xl">{T.desc}</p>

        {isLoading && <Skeleton className="h-10 w-56" />}
        {isError && (
          <div className="flex items-center gap-3 flex-wrap text-sm">
            <span className="text-destructive">{T.loadError}</span>
            <Button variant="outline" size="sm" onClick={() => refetch()}>{T.retry}</Button>
          </div>
        )}

        {!isLoading && !isError && !data?.connected && (
          <Button onClick={() => onConnect(false)} disabled={busy !== null}>
            {busy === "connect" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {busy === "connect" ? T.connecting : T.connect}
          </Button>
        )}

        {data?.connected && (
          <>
            <dl className="grid gap-3 sm:grid-cols-3 text-sm">
              <div><dt className="text-muted-foreground">{T.account}</dt><dd className="font-medium break-all">{data.accountEmail || "—"}</dd></div>
              <div><dt className="text-muted-foreground">{T.statusLabel}</dt>
                <dd className={statusBad ? "font-medium text-destructive" : "font-medium"} data-testid="google-calendar-status">{statusLabel}</dd></div>
              <div><dt className="text-muted-foreground">{T.lastSync}</dt><dd className="font-medium">{data.lastSyncAt ? fmt(data.lastSyncAt) : T.never}</dd></div>
            </dl>

            {data.reconnectRequired ? (
              <Button onClick={() => onConnect(true)} disabled={busy !== null}>
                {busy === "connect" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {T.reconnect}
              </Button>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
                  <div>
                    <Label htmlFor="gcal-enabled" className="font-medium">{T.enable}</Label>
                    <p className="text-xs text-muted-foreground mt-1">{T.enableHint}</p>
                  </div>
                  <Switch id="gcal-enabled" checked={enabled} onCheckedChange={setEnabled} />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gcal-destination">{T.destination}</Label>
                  <Select value={destination || undefined} onValueChange={setDestination}>
                    <SelectTrigger id="gcal-destination" className="w-full sm:max-w-md"><SelectValue placeholder={T.choose} /></SelectTrigger>
                    <SelectContent>
                      {calendars.filter((c) => c.canWrite).map((c) => (
                        <SelectItem key={c.id} value={c.id}>{c.name}{c.primary ? ` (${T.primary})` : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">{T.destinationHint}</p>
                </div>

                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">{T.availability}</legend>
                  <p className="text-xs text-muted-foreground">{T.availabilityHint}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {calendars.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-sm rounded-md border px-3 py-2 min-h-11 cursor-pointer">
                        <Checkbox
                          checked={availability.includes(c.id)}
                          onCheckedChange={(v) => setAvailability((prev) => v ? [...new Set([...prev, c.id])] : prev.filter((id) => id !== c.id))}
                        />
                        <span className="break-words min-w-0">{c.name}{c.primary ? ` (${T.primary})` : !c.canWrite ? ` (${T.readOnly})` : ""}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="flex gap-2 flex-wrap">
                  <Button onClick={onSave} disabled={busy !== null || !dirty}>
                    {busy === "save" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{T.save}
                  </Button>
                  <Button variant="outline" onClick={onSync} disabled={busy !== null || !data.isEnabled}>
                    {busy === "sync" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
                    {busy === "sync" ? T.syncing : T.syncNow}
                  </Button>
                </div>
              </>
            )}

            <div className="space-y-2">
              <h3 className="text-sm font-medium flex items-center gap-2">
                {(data.issues?.length ?? 0) > 0 && <AlertTriangle className="w-4 h-4 text-warning" />}
                {T.issues}
              </h3>
              {(data.issues?.length ?? 0) === 0 ? (
                <p className="text-sm text-muted-foreground">{T.noIssues}</p>
              ) : (
                <ul className="space-y-2" data-testid="google-calendar-issues">
                  {data.issues!.map((issue) => (
                    <li key={issue.id} className="flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                      <div className="min-w-0">
                        <p>{issueText(issue.kind)}</p>
                        {issue.meetingAt && <p className="text-xs text-muted-foreground">{T.meetingOn.replace("{d}", fmt(issue.meetingAt, true))}</p>}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button asChild variant="ghost" size="sm"><Link to="/calendar">{T.openCalendar}</Link></Button>
                        <Button variant="ghost" size="icon" aria-label={T.dismiss} onClick={() => dismissIssue(issue.id)}><X className="w-4 h-4" /></Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={busy !== null}>
                  {busy === "disconnect" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{T.disconnect}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{T.disconnectTitle}</AlertDialogTitle>
                  <AlertDialogDescription>{T.disconnectDesc}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{T.cancel}</AlertDialogCancel>
                  <AlertDialogAction onClick={onDisconnect}>{T.disconnect}</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </>
        )}
      </CardContent>
    </Card>
  );
}
