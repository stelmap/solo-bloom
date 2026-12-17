// Language and public title of an agreement document, read from its saved snapshot (AGR-06).
// deno-lint-ignore-file no-explicit-any

/** Language the document was written in (uk/pl) when the snapshot carries it; otherwise the fallback (legacy documents). */
export function snapshotLanguage(content: any, fallback: string): string {
  const lang = content && typeof content === "object" ? content.documentLanguage : null;
  return lang === "uk" || lang === "pl" ? lang : (fallback || "en");
}

/** Title disclosed before the client verifies their identity: a safety plan discloses none. */
export function preVerificationTitle(content: any): string {
  if (content && typeof content === "object" && content.starterKey === "safety_plan") return "";
  return String(content?.title || "");
}
