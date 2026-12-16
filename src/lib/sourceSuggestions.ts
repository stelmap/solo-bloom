/**
 * FIN-UX-01 D5 — standard "where did the client hear about you" suggestions for the ONE
 * per-practice source dictionary (client_sources). A suggestion is not stored anywhere until
 * it is picked; picking it reuses the practice's entry with the same name or creates it once.
 */
import { fx, fxHas, type FxKey, type FxLang } from "@/i18n/finUxText";
import type { SourceType } from "@/lib/clientSources";

export interface SuggestedSource { key: string; source_type: SourceType; brand?: string }
export const SOURCE_SUGGESTIONS: SuggestedSource[] = [
  { key: "clientReferral", source_type: "referral" }, { key: "colleagueReferral", source_type: "referral" },
  { key: "google", source_type: "organic_search" },
  { key: "instagram", source_type: "social", brand: "Instagram" }, { key: "facebook", source_type: "social", brand: "Facebook" },
  { key: "telegram", source_type: "social", brand: "Telegram" }, { key: "whatsapp", source_type: "social", brand: "WhatsApp" },
  { key: "viber", source_type: "social", brand: "Viber" }, { key: "tiktok", source_type: "social", brand: "TikTok" },
  { key: "website", source_type: "website" }, { key: "solobizz", source_type: "directory", brand: "Solo .Bizz" },
  { key: "platform", source_type: "directory" }, { key: "other", source_type: "other" },
];

export const normalizeSourceName = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s./_-]+/g, " ").trim();
export const suggestionName = (s: SuggestedSource, lang: FxLang) => s.brand ?? (fxHas(`s_${s.key}`) ? fx(lang, `s_${s.key}` as FxKey) : s.key);

/** Every spelling of a suggestion (all six languages), so "Telegram" or «Порадив клієнт» match an existing entry. */
const spellings = (s: SuggestedSource) => new Set((["uk", "en", "ru", "pl", "fr", "de"] as FxLang[]).map((l) => normalizeSourceName(suggestionName(s, l))));

export interface ExistingSource { id: string; name: string; is_active: boolean; source_type?: string }
export function findExistingSource<T extends ExistingSource>(existing: T[], name: string): T | undefined {
  const n = normalizeSourceName(name);
  return n ? existing.find((e) => normalizeSourceName(e.name) === n) : undefined;
}

export type SourceOption =
  | { kind: "existing"; id: string; name: string }
  | { kind: "suggestion"; key: string; name: string; source_type: SourceType };

/** Practice's own active entries first (plus the selected one), then suggestions it does not have yet. */
export function sourceOptions(existing: ExistingSource[], lang: FxLang, selectedId?: string | null): SourceOption[] {
  const own = existing.filter((e) => e.is_active || e.id === selectedId).map<SourceOption>((e) => ({ kind: "existing", id: e.id, name: e.name }));
  const taken = new Set(existing.map((e) => normalizeSourceName(e.name)));
  const extra = SOURCE_SUGGESTIONS.filter((s) => ![...spellings(s)].some((n) => taken.has(n)))
    .map<SourceOption>((s) => ({ kind: "suggestion", key: s.key, name: suggestionName(s, lang), source_type: s.source_type }));
  return [...own, ...extra];
}

/** What an explicit source change clears, so the form can say so instead of clearing silently. */
export function sourceChangeLoss(prev: { source_id: string | null; campaign_id: string | null; referred_by_client_id?: string | null; referred_by_name?: string | null }, nextSourceId: string | null) {
  if (prev.source_id === nextSourceId) return { campaign: false, referral: false };
  return { campaign: !!prev.campaign_id, referral: !!(prev.referred_by_client_id || prev.referred_by_name) };
}
