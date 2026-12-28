import { useMemo } from "react";
import { CheckCircle2, Clock, History, Mail, AlertTriangle } from "lucide-react";
import { useLanguage } from "@/i18n/LanguageContext";
import { groupHistoryText } from "@/i18n/groupHistoryText";
import { useRegistrationEmailEvents } from "@/hooks/useGroups";
import { buildRegistrationTimeline } from "@/lib/groupRegistrationHistory";
import { cn } from "@/lib/utils";

/** Read-only timeline under an application's answers: stored application events plus linked email records. */
export function GroupRegistrationHistory({ registration }: { registration: any }) {
  const { lang } = useLanguage();
  const h = groupHistoryText(lang);
  const { data: emails, isLoading, isError } = useRegistrationEmailEvents(registration.id);
  const items = useMemo(() => buildRegistrationTimeline(registration, emails ?? []), [registration, emails]);
  const fmt = (iso: string) => new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const hasEmails = items.some(i => i.kind === "email");

  return (
    <section aria-labelledby={`history-${registration.id}`} className="space-y-2 pt-2 border-t border-border">
      <h4 id={`history-${registration.id}`} className="text-base font-semibold flex items-center gap-2"><History className="h-4 w-4 text-primary" />{h.title}</h4>
      <ol className="space-y-2">
        {items.map(i => {
          const bad = i.kind === "email" && ["failed", "suppressed", "bounced", "complained"].includes(i.state);
          const Icon = i.kind === "status" ? CheckCircle2 : bad ? AlertTriangle : i.state === "queued" ? Clock : Mail;
          return (
            <li key={i.id} className="flex gap-3 text-sm min-w-0">
              <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", bad ? "text-destructive" : "text-muted-foreground")} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-medium [overflow-wrap:anywhere]">
                  {i.kind === "status" ? h[i.event] : h.mail[i.type]}
                  {i.kind === "email" && <span className="font-normal text-muted-foreground"> · {h.to[i.role]}</span>}
                </p>
                {i.kind === "email" && i.subject && <p className="text-muted-foreground [overflow-wrap:anywhere]">{h.subject}: {i.subject}</p>}
                {i.kind === "email" && <p className={cn(bad ? "text-destructive" : "text-muted-foreground")} title={i.state === "accepted" ? h.acceptedHint : undefined}>{h.state[i.state]}</p>}
                <p className="text-xs text-muted-foreground"><time dateTime={i.at}>{fmt(i.at)}</time></p>
              </div>
            </li>
          );
        })}
      </ol>
      {isLoading ? <p className="text-sm text-muted-foreground">{h.loading}</p>
        : isError ? <p role="status" className="text-sm text-muted-foreground">{h.unavailable}</p>
        : !hasEmails ? <p className="text-sm text-muted-foreground rounded-md bg-muted/40 p-3">{h.noEmails}</p>
        : items.some(i => i.kind === "email" && i.state === "accepted") && <p className="text-xs text-muted-foreground">{h.acceptedHint}</p>}
    </section>
  );
}
