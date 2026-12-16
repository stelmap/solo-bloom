import { useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useCampaigns, useClientSources, useSaveSource } from "@/hooks/useClientSources";
import { useClients } from "@/hooks/useData";
import { useLanguage } from "@/i18n/LanguageContext";
import { fx, FX_LANGS, type FxKey, type FxLang } from "@/i18n/finUxText";
import { useSourceCopy } from "@/lib/clientSourcesCopy";
import { describeError } from "@/lib/errorMessages";
import { findExistingSource, sourceChangeLoss, sourceOptions, type SourceOption } from "@/lib/sourceSuggestions";
import { cn } from "@/lib/utils";

export interface SourceValue {
  source_id: string | null;
  campaign_id: string | null;
  referred_by_client_id?: string | null;
  referred_by_name?: string | null;
}

const NONE = "__none__";

/**
 * Optional acquisition fields on the practice's one source dictionary. The list is searchable,
 * offers standard suggestions the practice does not have yet (created on first use, never
 * duplicated) and lets a custom name be added in place, so the surrounding form keeps its data.
 * `withReferral` shows "Who referred?" for referral-type sources (client form); expenses only
 * need source + campaign. An explicit source change says what it clears and can be undone.
 */
export function SourcePicker({ value, onChange, withReferral = false, excludeClientId, title }: {
  value: SourceValue; onChange: (v: SourceValue) => void; withReferral?: boolean; excludeClientId?: string; title?: string;
}) {
  const c = useSourceCopy();
  const { lang: appLang } = useLanguage();
  const lang = ((FX_LANGS as readonly string[]).includes(appLang) ? appLang : "en") as FxLang;
  const f = (k: FxKey, ...a: Array<string | number>) => fx(lang, k, ...a);
  const { toast } = useToast();
  const { data: sources = [] } = useClientSources();
  const { data: campaigns = [] } = useCampaigns();
  const { data: clients = [] } = useClients();
  const saveSource = useSaveSource();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [undo, setUndo] = useState<{ prev: SourceValue; lost: string } | null>(null);

  const current = sources.find((s) => s.id === value.source_id);
  const options = sourceOptions(sources, lang, value.source_id);
  const sourceCampaigns = campaigns.filter((x) => x.source_id === value.source_id && (x.status !== "finished" || x.id === value.campaign_id));
  const isReferral = current?.source_type === "referral";
  const typed = query.trim();
  const canAdd = typed.length > 0 && typed.length <= 120 && !findExistingSource(sources, typed) && !options.some((o) => o.name.toLowerCase() === typed.toLowerCase());

  const apply = (sourceId: string | null) => {
    if (sourceId === value.source_id) return;
    const loss = sourceChangeLoss(value, sourceId);
    const lost = [loss.campaign ? f("campaign").toLowerCase() : "", loss.referral && withReferral ? f("whoRef").toLowerCase() : ""].filter(Boolean).join(", ");
    setUndo(lost ? { prev: value, lost } : null);
    onChange({ ...value, source_id: sourceId, campaign_id: null, ...(withReferral ? { referred_by_client_id: null, referred_by_name: null } : {}) });
  };
  const close = () => { setOpen(false); setQuery(""); };
  const pick = async (o: SourceOption) => {
    if (o.kind === "existing") { apply(o.id); close(); return; }
    await create(o.name, o.source_type);
  };
  const create = async (name: string, source_type: string) => {
    if (saveSource.isPending) return;
    // Reuse the practice's entry when the name already exists; otherwise create it once.
    const found = findExistingSource(sources, name);
    if (found) { apply(found.id); close(); return; }
    try {
      const saved = await saveSource.mutateAsync({ name, source_type } as any);
      apply(saved.id); close();
    } catch (e: any) {
      toast({ title: c("clientSource"), description: describeError(e?.message), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border p-3 sm:col-span-2" data-testid="source-picker">
      <p className="text-sm font-medium text-foreground">{title ?? c("acquisition")}</p>
      <div className="space-y-2">
        <Label id="source-picker-label">{c("clientSource")}</Label>
        <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery(""); }}>
          <PopoverTrigger asChild>
            <Button type="button" variant="outline" role="combobox" aria-expanded={open} aria-labelledby="source-picker-label" data-testid="source-trigger"
              className={cn("w-full justify-between font-normal", !current && "text-muted-foreground")}>
              <span className="truncate">{current?.name ?? c("none")}</span><ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[--radix-popover-trigger-width] min-w-64 p-0" align="start">
            <Command>
              <CommandInput placeholder={f("search")} value={query} onValueChange={setQuery} maxLength={120} />
              <CommandList className="max-h-72">
                <CommandEmpty>{c("none")}</CommandEmpty>
                <CommandGroup>
                  <CommandItem value={`${c("none")} __none`} onSelect={() => { apply(null); close(); }} data-testid="source-option-none">
                    <Check className={cn("mr-2 h-4 w-4", !value.source_id ? "opacity-100" : "opacity-0")} />{c("none")}
                  </CommandItem>
                  {options.map((o) => (
                    <CommandItem key={o.kind === "existing" ? o.id : `s:${o.key}`} value={o.name} disabled={saveSource.isPending} onSelect={() => pick(o)} data-testid="source-option">
                      <Check className={cn("mr-2 h-4 w-4", o.kind === "existing" && o.id === value.source_id ? "opacity-100" : "opacity-0")} />{o.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
                {canAdd && (
                  <CommandGroup forceMount>
                    <CommandItem forceMount value={`__add ${typed}`} disabled={saveSource.isPending} onSelect={() => create(typed, "other")} data-testid="source-add-custom">
                      <Plus className="mr-2 h-4 w-4" />{f("addCustom", typed)}
                    </CommandItem>
                  </CommandGroup>
                )}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {undo && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground" role="status" data-testid="source-change-note">
            <span>{f("changed", undo.lost)}</span>
            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => { onChange(undo.prev); setUndo(null); }}>{f("undo")}</button>
          </p>
        )}
      </div>

      {withReferral && isReferral && (
        <div className="space-y-2">
          <Label>{c("referredBy")}</Label>
          <Select
            value={value.referred_by_client_id ?? NONE}
            onValueChange={(v) => onChange({ ...value, referred_by_client_id: v === NONE ? null : v, referred_by_name: v === NONE ? value.referred_by_name ?? null : null })}
          >
            <SelectTrigger><SelectValue placeholder={c("referrerClient")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{c("referrerClient")}: —</SelectItem>
              {(clients as any[]).filter((x) => x.id !== excludeClientId).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {!value.referred_by_client_id && (
            <Input
              value={value.referred_by_name ?? ""}
              maxLength={200}
              placeholder={c("referrerOther")}
              onChange={(e) => onChange({ ...value, referred_by_name: e.target.value || null })}
            />
          )}
        </div>
      )}

      {value.source_id && sourceCampaigns.length > 0 && (
        <div className="space-y-2">
          <Label className="text-muted-foreground">{c("campaign")}</Label>
          <Select value={value.campaign_id ?? NONE} onValueChange={(v) => onChange({ ...value, campaign_id: v === NONE ? null : v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{c("noCampaign")}</SelectItem>
              {sourceCampaigns.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  );
}
