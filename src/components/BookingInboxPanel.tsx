import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ClientPicker } from "@/components/ClientPicker";
import { useClients, useServices, useCreateClient, useProfile } from "@/hooks/useData";
import {
  useBookingRequests, useConfirmBookingRequest,
  useDeclineBookingRequest, useLinkBookingRequestClient,
  type BookingRequestRow,
} from "@/hooks/useBookingInbox";
import { toast } from "@/hooks/use-toast";
import {
  Loader2, Mail, Phone, CheckCircle2, XCircle, UserPlus,
  RefreshCw, Inbox, ChevronDown, ChevronUp, MailCheck, MailX, Send,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { confirmationEmailReason, sendBookingConfirmationEmail, type ConfirmationEmailResult } from "@/lib/sendBookingConfirmationEmail";
import { describeError } from "@/lib/errorMessages";
import { useLanguage } from "@/i18n/LanguageContext";
import { emailFailureMessage, emailOutcomeText } from "@/i18n/emailOutcomeText";
import { formatWallClock } from "@/lib/timeFormat";


// Booking slots are stored as wall-clock times labelled UTC — render them in
// UTC so the inbox matches the public booking page, calendar and emails.

export function BookingInboxPanel({ className }: { className?: string }) {
  const { t, lang } = useLanguage();
  const fmt = (s: string) => formatWallClock(s, lang);
  const { data: rows = [], isLoading, refetch, isFetching } = useBookingRequests();
  const { data: services = [] } = useServices();
  const { data: clients = [] } = useClients();
  const { data: profile } = useProfile();
  const createClient = useCreateClient();

  const pending = useMemo(
    () => rows.filter((r) => r.status === "pending" || r.status === "needs_linking"),
    [rows],
  );
  // Surface the most recently confirmed requests so therapists can see
  // delivery status of the confirmation email and resend if needed.
  const recentlyConfirmed = useMemo(
    () => rows.filter((r) => r.status === "confirmed").slice(0, 5),
    [rows],
  );

  const confirm = useConfirmBookingRequest();
  const decline = useDeclineBookingRequest();
  const link = useLinkBookingRequestClient();

  const [linkingFor, setLinkingFor] = useState<BookingRequestRow | null>(null);
  const [linkClientId, setLinkClientId] = useState<string>("");
  const [confirmingFor, setConfirmingFor] = useState<BookingRequestRow | null>(null);
  const [confirmServiceId, setConfirmServiceId] = useState<string>("");
  const [confirmClientId, setConfirmClientId] = useState<string>("");
  const [collapsedMobile, setCollapsedMobile] = useState(true);

  // Create-client-from-request dialog state
  const [creatingFor, setCreatingFor] = useState<BookingRequestRow | null>(null);
  const [newClientName, setNewClientName] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientNotes, setNewClientNotes] = useState("");

  async function sendConfirmationEmail(
    req: BookingRequestRow,
    serviceId?: string,
  ): Promise<ConfirmationEmailResult> {
    const result = await sendBookingConfirmationEmail({
      req,
      profile,
      services: services as any[],
      serviceId,
    });
    refetch();
    return result;
  }

  async function resendConfirmationEmail(req: BookingRequestRow) {
    const res = await sendConfirmationEmail(req);
    if (res.ok) {
      toast({ title: t("bookingInbox.emailSent"), description: t("bookingInbox.emailSentTo", { email: req.email }) });
    } else {
      toast({
        title: t("bookingInbox.emailFailed"),
        description: confirmationEmailReason(t, res.ok === false ? res.error : null) ?? t("bookingInbox.emailFailedTo", { email: req.email }),
        variant: "destructive",
      });
    }
  }

  async function handleConfirm(req: BookingRequestRow) {
    const cid = req.client_id ?? confirmClientId;
    if (!cid) {
      toast({ title: t("bookingInbox.chooseClient"), variant: "destructive" });
      return;
    }
    try {
      await confirm.mutateAsync({ id: req.id, client_id: cid, service_id: confirmServiceId || undefined });
      // Notify the client at the exact email from the request, and surface
      // delivery status so the therapist knows whether the email went out.
      const emailRes = await sendConfirmationEmail(req, confirmServiceId || undefined);
      if (emailRes.ok) {
        toast({
          title: t("bookingInbox.confirmed"),
          description: t("bookingInbox.confirmedEmailSentTo", { email: req.email }),
        });
      } else {
        toast({
          title: t("bookingInbox.confirmedEmailFailed"),
          description: confirmationEmailReason(t, emailRes.ok === false ? emailRes.error : null) ?? t("bookingInbox.emailFailedTo", { email: req.email }),
          variant: "destructive",
        });
      }
      setConfirmingFor(null); setConfirmClientId(""); setConfirmServiceId("");
    } catch (e: any) {
      toast({ title: t("common.error"), description: describeError(e, "bookingInbox.confirmFailed"), variant: "destructive" });
    }
  }

  async function handleDecline(req: BookingRequestRow) {
    try {
      const { email } = await decline.mutateAsync({ id: req.id, reason: "cancelled_therapist", language: lang });
      if (email && email.ok === false) {
        toast({ title: emailOutcomeText(lang).declinedNoEmail, description: emailFailureMessage(lang, email.code, "manual"), variant: "destructive" });
      } else {
        toast({ title: t("bookingInbox.toastDeclined") });
      }
    } catch (e: any) {
      toast({ title: t("bookingInbox.toastCouldNotUpdate"), description: describeError(e.message), variant: "destructive" });
    }
  }

  async function handleLink() {
    if (!linkingFor || !linkClientId) return;
    try {
      await link.mutateAsync({ id: linkingFor.id, client_id: linkClientId });
      toast({ title: t("bookingInbox.toastLinked") });
      setLinkingFor(null); setLinkClientId("");
    } catch (e: any) {
      toast({ title: t("bookingInbox.toastCouldNotLink"), description: describeError(e.message), variant: "destructive" });
    }
  }

  function openCreateClient(req: BookingRequestRow) {
    setCreatingFor(req);
    setNewClientName(`${req.first_name}${req.last_name ? " " + req.last_name : ""}`.trim());
    setNewClientEmail(req.email);
    setNewClientPhone(req.phone ?? "");
    setNewClientNotes(req.comment ?? "");
  }

  async function handleCreateClientAndLink() {
    if (!creatingFor) return;
    const email = newClientEmail.trim().toLowerCase();
    if (!newClientName.trim() || !email) {
      toast({ title: t("bookingInbox.toastNameEmailReq"), variant: "destructive" });
      return;
    }
    try {
      // De-dup guard: if a client with this email already exists, link instead of creating
      const existing = (clients as any[]).find(
        (c) => (c.email || "").toLowerCase() === email,
      );
      const clientId = existing
        ? existing.id
        : (await createClient.mutateAsync({
            name: newClientName.trim(),
            email,
            phone: newClientPhone.trim() || undefined,
            notes: newClientNotes.trim() || undefined,
          })).id;

      await link.mutateAsync({ id: creatingFor.id, client_id: clientId });
      toast({
        title: existing ? t("bookingInbox.toastLinkedExisting") : t("bookingInbox.toastCreated"),
        description: existing ? t("bookingInbox.toastMatchedBy", { name: existing.name }) : undefined,
      });
      // Continue straight into confirmation so the appointment is created too.
      const req = creatingFor;
      setCreatingFor(null);
      setConfirmingFor({ ...req, client_id: clientId });
      setConfirmClientId(clientId);
      setConfirmServiceId((services as any[])[0]?.id ?? "");
    } catch (e: any) {
      toast({ title: t("bookingInbox.toastCouldNotCreate"), description: describeError(e.message), variant: "destructive" });
    }
  }


  return (
    <aside className={cn("bg-card rounded-xl border border-border flex flex-col", className)}>
      <header className="px-4 py-3 border-b border-border flex items-center gap-2">
        <Inbox className="h-4 w-4 text-primary" />
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{t("bookingInbox.title")}</h2>
          <p className="text-xs text-muted-foreground">
            {pending.length === 0 ? t("bookingInbox.noPending") : t("bookingInbox.pendingCount", { count: pending.length })}
          </p>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={t("bookingInbox.refresh")} onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 lg:hidden"
          aria-label={t(collapsedMobile ? "bookingInbox.expand" : "bookingInbox.collapse")}
          onClick={() => setCollapsedMobile((v) => !v)}
        >
          {collapsedMobile ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </Button>
      </header>

      <div className={cn(
        "flex-1 overflow-y-auto p-3 space-y-2",
        collapsedMobile ? "hidden lg:block" : "block",
      )}>
        {isLoading && (
          <div className="text-center text-sm text-muted-foreground py-6">
            <Loader2 className="h-4 w-4 animate-spin inline mr-2" /> {t("bookingInbox.loading")}
          </div>
        )}
        {!isLoading && pending.length === 0 && (
          <div className="text-center text-sm text-muted-foreground py-8">
            <Inbox className="h-6 w-6 mx-auto mb-2 opacity-40" />
            {t("bookingInbox.caughtUp")}
          </div>
        )}
        {pending.map((r) => (
          <div
            key={r.id}
            className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground truncate">
                  {r.first_name} {r.last_name ?? ""}
                </p>
                <p className="text-xs text-muted-foreground">{fmt(r.requested_slot_at)} · {t("bookingInbox.minutes", { count: r.duration_minutes })}</p>
              </div>
              {r.status === "needs_linking" && (
                <span className="text-[10px] font-semibold uppercase tracking-wide rounded bg-orange-500/15 text-orange-700 dark:text-orange-400 px-1.5 py-0.5">
                  {t("bookingInbox.actLink")}
                </span>
              )}
            </div>
            <div className="text-xs text-muted-foreground space-y-0.5">
              <a href={`mailto:${r.email}`} className="hover:text-foreground inline-flex items-center gap-1">
                <Mail className="h-3 w-3" /> {r.email}
              </a>
              {r.phone && (
                <div>
                  <a href={`tel:${r.phone}`} className="hover:text-foreground inline-flex items-center gap-1">
                    <Phone className="h-3 w-3" /> {r.phone}
                  </a>
                </div>
              )}
              {r.matched_client_name && (
                <p className="text-foreground/80">{t("bookingInbox.matched")}: {r.matched_client_name}</p>
              )}
            </div>
            {r.comment && (
              <p className="text-xs whitespace-pre-wrap break-words bg-background/60 rounded p-2 border border-border">
                {r.comment}
              </p>
            )}
            <div className="flex flex-wrap gap-1 pt-1">
              {r.status === "needs_linking" && (
                <>
                  <Button size="sm" variant="outline" className="h-7 px-2 gap-1"
                    onClick={() => { setLinkingFor(r); setLinkClientId(""); }}>
                    <UserPlus className="h-3 w-3" /> {t("bookingInbox.actLink")}
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 px-2 gap-1"
                    onClick={() => openCreateClient(r)}>
                    <UserPlus className="h-3 w-3" /> {t("bookingInbox.actCreateNew")}
                  </Button>
                </>
              )}
              <Button size="sm" className="h-7 px-2 gap-1 flex-1"
                onClick={() => {
                  setConfirmingFor(r);
                  setConfirmClientId(r.client_id ?? "");
                  setConfirmServiceId((services as any[])[0]?.id ?? "");
                }}>
                <CheckCircle2 className="h-3 w-3" /> {t("bookingInbox.actConfirm")}
              </Button>
              <Button size="sm" variant="ghost" className="h-7 px-2" aria-label={t("bookingInbox.toastDeclined")} onClick={() => handleDecline(r)}>
                <XCircle className="h-3.5 w-3.5" />
              </Button>
            </div>

          </div>
        ))}

        {recentlyConfirmed.length > 0 && (
          <div className="pt-3 mt-2 border-t border-border space-y-2">
            <p className="text-[11px] uppercase tracking-wide font-semibold text-muted-foreground px-1">
              {t("bookingInbox.recentlyConfirmed")}
            </p>
            {recentlyConfirmed.map((r) => {
              const sent = r.confirmation_email_status === "sent";
              const failed = r.confirmation_email_status === "failed";
              return (
                <div
                  key={r.id}
                  className="rounded-lg border border-border bg-background p-3 space-y-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {r.first_name} {r.last_name ?? ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fmt(r.requested_slot_at)} · {t("bookingInbox.minutes", { count: r.duration_minutes })}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    {sent ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                        <MailCheck className="h-3.5 w-3.5" />
                        {t("bookingInbox.emailStatusSent")}
                      </span>
                    ) : failed ? (
                      <span
                        className="inline-flex items-center gap-1 text-xs text-destructive"
                        title={confirmationEmailReason(t, r.confirmation_email_error) ?? r.confirmation_email_error ?? undefined}
                      >
                        <MailX className="h-3.5 w-3.5" />
                        {t("bookingInbox.emailStatusFailed")}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Mail className="h-3.5 w-3.5" />
                        {t("bookingInbox.emailStatusUnknown")}
                      </span>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 gap-1"
                      onClick={() => resendConfirmationEmail(r)}
                    >
                      <Send className="h-3 w-3" />
                      {failed ? t("bookingInbox.retryEmail") : t("bookingInbox.resend")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Link client */}
      <Dialog open={!!linkingFor} onOpenChange={(o) => !o && setLinkingFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("bookingInbox.linkTitle")}</DialogTitle>
            <DialogDescription>
              {linkingFor && (<>{t("bookingInbox.requesterLbl")} <strong>{linkingFor.first_name} {linkingFor.last_name ?? ""}</strong> ({linkingFor.email})</>)}
            </DialogDescription>
          </DialogHeader>
          <ClientPicker clients={(clients as any[]).filter((c: any) => c.status !== "archived")} value={linkClientId} onChange={setLinkClientId} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setLinkingFor(null)}>{t("bookingInbox.cancel")}</Button>
            <Button disabled={!linkClientId || link.isPending} onClick={handleLink}>
              {link.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {t("bookingInbox.linkBtn")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm */}
      <Dialog open={!!confirmingFor} onOpenChange={(o) => !o && setConfirmingFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("bookingInbox.confirmTitle")}</DialogTitle>
            <DialogDescription>
              {confirmingFor && t("bookingInbox.confirmDesc", { slot: fmt(confirmingFor.requested_slot_at) })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {confirmingFor && !confirmingFor.client_id && (
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">{t("bookingInbox.clientLbl")}</label>
                <ClientPicker clients={(clients as any[]).filter((c: any) => c.status !== "archived")} value={confirmClientId} onChange={setConfirmClientId} />
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1 mt-1"
                  onClick={() => {
                    const req = confirmingFor;
                    setConfirmingFor(null);
                    openCreateClient(req);
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" /> {t("bookingInbox.newClient")}
                </Button>
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t("bookingInbox.serviceLbl")}</label>
              <Select value={confirmServiceId} onValueChange={setConfirmServiceId}>
                <SelectTrigger><SelectValue placeholder={t("bookingInbox.pickService")} /></SelectTrigger>
                <SelectContent>
                  {(services as any[]).map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmingFor(null)}>{t("bookingInbox.cancel")}</Button>
            <Button disabled={confirm.isPending} onClick={() => confirmingFor && handleConfirm(confirmingFor)}>
              {confirm.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {t("bookingInbox.confirmBtn")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create new client from request */}
      <Dialog open={!!creatingFor} onOpenChange={(o) => !o && setCreatingFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("bookingInbox.createTitle")}</DialogTitle>
            <DialogDescription>
              {t("bookingInbox.createPrefill")} {t("bookingInbox.createDesc")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t("bookingInbox.nameLbl")}</label>
              <Input value={newClientName} onChange={(e) => setNewClientName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t("bookingInbox.emailLbl")}</label>
              <Input type="email" value={newClientEmail} onChange={(e) => setNewClientEmail(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t("bookingInbox.phoneLbl")}</label>
              <Input value={newClientPhone} onChange={(e) => setNewClientPhone(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">{t("bookingInbox.notesLbl")}</label>
              <Input value={newClientNotes} onChange={(e) => setNewClientNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreatingFor(null)}>{t("bookingInbox.cancel")}</Button>
            <Button disabled={createClient.isPending || link.isPending} onClick={handleCreateClientAndLink}>
              {(createClient.isPending || link.isPending) ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {t("bookingInbox.saveClient")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </aside>

  );
}
