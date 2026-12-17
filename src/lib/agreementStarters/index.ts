// Information Agreement starter catalogue (AGR-06): three document kinds × two document languages.
// A starter is identified by `starterKey` + `documentLanguage` stored inside the version's content
// JSON, never by its editable name, so the identity survives the editor, new drafts, client
// customisation and the signed snapshot.
import {
  INFORMED_CONSENT_PL, INFORMED_CONSENT_UK, PERSONAL_DATA_PL, PERSONAL_DATA_UK,
  SAFETY_PLAN_PL, SAFETY_PLAN_UK, type StarterBody,
} from "./texts";

export type StarterKey = "informed_consent" | "personal_data" | "safety_plan";
export type DocumentLanguage = "uk" | "pl";
export type StarterIdentity = { starterKey: StarterKey; documentLanguage: DocumentLanguage };

export const STARTER_KEYS: StarterKey[] = ["informed_consent", "personal_data", "safety_plan"];
export const DOCUMENT_LANGUAGES: DocumentLanguage[] = ["uk", "pl"];

/** How a document language is shown: stored uk/pl, displayed UA/PL. */
export const LANGUAGE_BADGE: Record<DocumentLanguage, { code: string; name: string }> = {
  uk: { code: "UA", name: "Українська" },
  pl: { code: "PL", name: "Polski" },
};

const BODIES: Record<StarterKey, Record<DocumentLanguage, StarterBody>> = {
  informed_consent: { uk: INFORMED_CONSENT_UK, pl: INFORMED_CONSENT_PL },
  personal_data: { uk: PERSONAL_DATA_UK, pl: PERSONAL_DATA_PL },
  safety_plan: { uk: SAFETY_PLAN_UK, pl: SAFETY_PLAN_PL },
};

export function starterBody(key: StarterKey, lang: DocumentLanguage): StarterBody {
  return BODIES[key][lang];
}

/** Content JSON of a fresh v1 draft, carrying its identity. */
export function starterContent(key: StarterKey, lang: DocumentLanguage) {
  const b = BODIES[key][lang];
  return JSON.parse(JSON.stringify({
    title: b.title,
    ...(b.sessionBlock ?? {}),
    sections: b.sections,
    starterKey: key,
    documentLanguage: lang,
  }));
}
export function starterControls(key: StarterKey, lang: DocumentLanguage) {
  return JSON.parse(JSON.stringify(BODIES[key][lang].controls));
}

export function isDocumentLanguage(v: unknown): v is DocumentLanguage {
  return v === "uk" || v === "pl";
}

/** Identity saved in a version / instance / revision content JSON, or null for unmarked content. */
export function starterIdentity(content: unknown): StarterIdentity | null {
  const c = content as { starterKey?: unknown; documentLanguage?: unknown } | null;
  if (!c || typeof c !== "object") return null;
  if (!STARTER_KEYS.includes(c.starterKey as StarterKey) || !isDocumentLanguage(c.documentLanguage)) return null;
  return { starterKey: c.starterKey as StarterKey, documentLanguage: c.documentLanguage };
}

/** Language the document itself is written in, from its snapshot; null for legacy content. */
export function documentLanguageOf(content: unknown): DocumentLanguage | null {
  return starterIdentity(content)?.documentLanguage ?? null;
}

/** The session formats / cycle block belongs to the informed consent and to unmarked (legacy, manual) documents only. */
export function hasSessionBlock(content: unknown): boolean {
  const id = starterIdentity(content);
  return !id || id.starterKey === "informed_consent";
}

export type StarterTemplateRow = { id: string; is_system_starter?: boolean | null; created_at?: string | null };
export type StarterVersionRow = { id: string; template_id: string; version_number: number; content?: unknown };

/** Identity of a saved template; the Ukrainian consent loaded before AGR-06 has no mark and is recognised by the system flag. */
export function templateIdentity(tpl: StarterTemplateRow, versions: StarterVersionRow[]): StarterIdentity | null {
  if (!tpl.is_system_starter) return null; // custom templates are never starters, whatever they are called
  const own = versions.filter((v) => v.template_id === tpl.id).sort((a, b) => b.version_number - a.version_number);
  if (own.length === 0) return null;
  for (const v of own) {
    const id = starterIdentity(v.content);
    if (id) return id;
  }
  return { starterKey: "informed_consent", documentLanguage: "uk" };
}

export function latestVersion(templateId: string, versions: StarterVersionRow[]): StarterVersionRow | null {
  return versions.filter((v) => v.template_id === templateId).sort((a, b) => b.version_number - a.version_number)[0] ?? null;
}

/** The owner's template for one kind + language; the oldest wins so repeated lookups are stable. */
export function findStarterTemplate<T extends StarterTemplateRow>(
  templates: T[], versions: StarterVersionRow[], key: StarterKey, lang: DocumentLanguage,
): T | null {
  const matches = templates.filter((tpl) => {
    const id = templateIdentity(tpl, versions);
    return !!id && id.starterKey === key && id.documentLanguage === lang;
  });
  matches.sort((a, b) => String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")) || a.id.localeCompare(b.id));
  return matches[0] ?? null;
}

/* ───────── unfinished markers ───────── */

/** An editable placeholder for a missing essential, e.g. [[ВКАЖІТЬ: телефон]] or [[UZUPEŁNIJ: numer]]. */
export const MARKER_RE = /\[\[[\s\S]*?\]\]/g;

export function unfinishedMarkers(content: unknown, controls?: unknown): string[] {
  const c = (content ?? {}) as { title?: unknown; sections?: Array<{ heading?: unknown; body?: unknown }> };
  const texts: string[] = [String(c.title ?? "")];
  (Array.isArray(c.sections) ? c.sections : []).forEach((s) => texts.push(String(s?.heading ?? ""), String(s?.body ?? "")));
  (Array.isArray(controls) ? controls : []).forEach((k: any) => texts.push(String(k?.label ?? "")));
  return texts.flatMap((t) => t.match(MARKER_RE) ?? []);
}

/** Markers that stop a client link: only documents created from the AGR-06 catalogue are guarded. */
export function markersBlockingLink(content: unknown, controls?: unknown): string[] {
  return starterIdentity(content) ? unfinishedMarkers(content, controls) : [];
}

/** The title is shown before the client verifies their identity, so a safety plan's title is not customised per client. */
export function isTitleLocked(content: unknown): boolean {
  return starterIdentity(content)?.starterKey === "safety_plan";
}

/* ───────── open or create ───────── */

type Db = { from: (table: string) => any };
export type OpenStarterResult = { templateId: string; versionId: string; created: boolean };

const inFlight = new Map<string, Promise<OpenStarterResult>>();

async function loadStarters(db: Db, userId: string) {
  const { data: templates, error } = await db
    .from("agreement_templates")
    .select("id, is_system_starter, created_at")
    .eq("user_id", userId)
    .eq("is_system_starter", true);
  if (error) throw error;
  const rows = (templates ?? []) as StarterTemplateRow[];
  if (rows.length === 0) return { templates: rows, versions: [] as StarterVersionRow[] };
  const { data: versions, error: vErr } = await db
    .from("agreement_template_versions")
    .select("id, template_id, version_number, content")
    .in("template_id", rows.map((r) => r.id));
  if (vErr) throw vErr;
  return { templates: rows, versions: (versions ?? []) as StarterVersionRow[] };
}

async function removeTemplate(db: Db, templateId: string) {
  await db.from("agreement_template_versions").delete().eq("template_id", templateId);
  await db.from("agreement_templates").delete().eq("id", templateId);
}

async function run(db: Db, userId: string, key: StarterKey, lang: DocumentLanguage): Promise<OpenStarterResult> {
  const before = await loadStarters(db, userId);
  const existing = findStarterTemplate(before.templates, before.versions, key, lang);
  if (existing) {
    // Reopen the latest version as it is; nothing is overwritten.
    return { templateId: existing.id, versionId: latestVersion(existing.id, before.versions)!.id, created: false };
  }

  const body = starterBody(key, lang);
  const { data: tpl, error } = await db
    .from("agreement_templates")
    .insert({ user_id: userId, name: body.name, description: body.description, language: lang, is_system_starter: true })
    .select()
    .single();
  if (error || !tpl) throw error ?? new Error("template_insert_failed");

  const { data: version, error: vErr } = await db
    .from("agreement_template_versions")
    .insert({
      template_id: tpl.id, user_id: userId, version_number: 1, status: "draft",
      content: starterContent(key, lang), controls: starterControls(key, lang),
    })
    .select()
    .single();
  if (vErr || !version) {
    // Never leave a template without its first version behind.
    await removeTemplate(db, tpl.id).catch(() => undefined);
    throw vErr ?? new Error("version_insert_failed");
  }

  // Another tab may have added the same starter meanwhile: keep the older one, drop ours.
  try {
    const after = await loadStarters(db, userId);
    const winner = findStarterTemplate(after.templates, after.versions, key, lang);
    if (winner && winner.id !== tpl.id) {
      await removeTemplate(db, tpl.id);
      return { templateId: winner.id, versionId: latestVersion(winner.id, after.versions)!.id, created: false };
    }
  } catch { /* the draft we created is valid; keep it */ }

  return { templateId: tpl.id, versionId: version.id, created: true };
}

/**
 * Opens the owner's template for this kind + language, creating its editable v1 draft only when none exists.
 * Calls for the same starter made while one is running share its result, so a double click adds one template.
 */
export function openOrCreateStarter(db: Db, userId: string, key: StarterKey, lang: DocumentLanguage): Promise<OpenStarterResult> {
  const slot = `${userId}:${key}:${lang}`;
  const running = inFlight.get(slot);
  if (running) return running;
  const p = run(db, userId, key, lang).finally(() => inFlight.delete(slot));
  inFlight.set(slot, p);
  return p;
}
