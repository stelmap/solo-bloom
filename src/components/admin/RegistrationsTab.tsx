import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/i18n/LanguageContext";
import { adminRegistrationsText } from "@/i18n/adminRegistrationsText";
import {
  filterRegistrations, isEndingSoon, registrationCounts, registrationStatus, sortNewestFirst, trialDaysLeft,
  type RegistrationFilter, type RegistrationRow, type RegistrationStatus,
} from "@/lib/adminRegistrations";

const PAGE = 1000;
const FILTERS: RegistrationFilter[] = ["all", "trial_active", "ending_soon", "trial_ended", "no_trial", "paid_or_licence"];
const STATS = ["total", "trial_active", "ending_soon", "trial_ended", "paid_or_licence"] as const;

/** Reads every page so the row cap of one response cannot hide registrations. */
async function fetchRegistrations(): Promise<RegistrationRow[]> {
  const all: RegistrationRow[] = [];
  for (;;) {
    const { data, error } = await supabase.rpc("admin_list_registrations" as any).range(all.length, all.length + PAGE - 1);
    if (error) throw error;
    const batch = (data as RegistrationRow[]) ?? [];
    all.push(...batch);
    if (batch.length === 0 || batch.length < PAGE) break;
  }
  return sortNewestFirst(all);
}

const badgeVariant = (s: RegistrationStatus): "default" | "secondary" | "destructive" | "outline" =>
  s === "paid" || s === "licence" ? "default" : s === "trial_active" ? "secondary" : "outline";

export function RegistrationsTab() {
  const { lang } = useLanguage();
  const tx = adminRegistrationsText(lang);
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const filter = (FILTERS.includes(params.get("show") as RegistrationFilter) ? params.get("show") : "all") as RegistrationFilter;
  const setParam = (key: string, value: string) =>
    setParams((prev) => { const n = new URLSearchParams(prev); if (value && value !== "all") n.set(key, value); else n.delete(key); return n; }, { replace: true });

  const { data: rows = [], isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["admin-registrations"], queryFn: fetchRegistrations, staleTime: 60_000,
  });

  const now = Date.now();
  const counts = useMemo(() => registrationCounts(rows, now), [rows, now]);
  const shown = useMemo(() => filterRegistrations(rows, { search, filter }, now), [rows, search, filter, now]);

  const dateTime = (d: string | null) => (d ? new Date(d).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" }) : tx.noDate);
  const date = (d: string | null) => (d ? new Date(d).toLocaleDateString(lang, { dateStyle: "medium" }) : tx.noDate);

  const view = shown.map((r) => {
    const status = registrationStatus(r);
    const left = trialDaysLeft(r, now);
    return { r, status, left, soon: isEndingSoon(r, now) };
  });
  const statusCell = (v: (typeof view)[number]) => (
    <div className="space-y-1">
      <Badge variant={badgeVariant(v.status)} data-testid="registration-status">{tx.status[v.status]}</Badge>
      {(v.status === "paid" || v.status === "licence") && (
        <div className="text-xs text-muted-foreground">
          {v.status === "paid" && v.r.plan_code ? <span className="capitalize">{v.r.plan_code}</span> : null}
          {v.status === "paid" && v.r.plan_code && v.r.access_until ? " · " : null}
          {v.r.access_until ? tx.until(date(v.r.access_until)) : null}
        </div>
      )}
    </div>
  );
  const daysCell = (v: (typeof view)[number]) =>
    v.left === null ? tx.noDate : (
      <span className={v.soon ? "font-medium text-orange-600" : v.left === 0 ? "text-muted-foreground" : ""}>{tx.days(v.left)}</span>
    );

  return (
    <div className="space-y-4" data-testid="registrations-tab">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {STATS.map((k) => (
          <Card key={k}>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-muted-foreground">{tx.stat[k]}</div>
              <div className="mt-1 text-2xl font-semibold" data-testid={`registrations-stat-${k}`}>{counts[k]}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Input aria-label={tx.search} placeholder={tx.search} value={search} onChange={(e) => setParam("q", e.target.value)} className="sm:max-w-xs" />
        <Select value={filter} onValueChange={(v) => setParam("show", v)}>
          <SelectTrigger className="sm:w-[260px]" aria-label={tx.colStatus}><SelectValue /></SelectTrigger>
          <SelectContent>
            {FILTERS.map((f) => <SelectItem key={f} value={f}>{tx.filter[f]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span className="ml-2">{tx.refresh}</span>
        </Button>
        <span className="text-sm text-muted-foreground sm:ml-auto" data-testid="registrations-shown">{tx.shown(shown.length, rows.length)}</span>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-destructive">{tx.loadError}</p>
      ) : isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{tx.loading}</p>
      ) : view.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{tx.empty}</p>
      ) : (
        <>
          {/* Phones: one card per account */}
          <ul className="space-y-3 md:hidden">
            {view.map((v) => (
              <li key={v.r.user_id}>
                <Card>
                  <CardContent className="space-y-3 p-4">
                    <div className="min-w-0">
                      <div className="font-medium break-words">{v.r.full_name || tx.noName}</div>
                      <div className="text-xs text-muted-foreground break-all">{v.r.email || v.r.user_id}</div>
                    </div>
                    {statusCell(v)}
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                      <dt className="text-muted-foreground">{tx.colRegistered}</dt><dd>{dateTime(v.r.registered_at)}</dd>
                      <dt className="text-muted-foreground">{tx.colTrialEnd}</dt><dd>{dateTime(v.r.trial_ends_at)}</dd>
                      <dt className="text-muted-foreground">{tx.colDaysLeft}</dt><dd>{daysCell(v)}</dd>
                    </dl>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
          <Card className="hidden md:block">
            <CardContent className="overflow-x-auto p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{tx.colUser}</TableHead>
                    <TableHead>{tx.colRegistered}</TableHead>
                    <TableHead>{tx.colTrialEnd}</TableHead>
                    <TableHead>{tx.colDaysLeft}</TableHead>
                    <TableHead>{tx.colStatus}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {view.map((v) => (
                    <TableRow key={v.r.user_id} data-testid="registration-row">
                      <TableCell>
                        <div className="font-medium">{v.r.full_name || tx.noName}</div>
                        <div className="text-xs text-muted-foreground">{v.r.email || v.r.user_id}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{dateTime(v.r.registered_at)}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{dateTime(v.r.trial_ends_at)}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{daysCell(v)}</TableCell>
                      <TableCell>{statusCell(v)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
