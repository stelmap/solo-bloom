import { LANGUAGE_BADGE, type DocumentLanguage } from "@/lib/agreementStarters";

/** Document language as stored uk/pl, shown as UA Українська / PL Polski. */
export function DocumentLanguageBadge({ language, label, short = false }: { language: DocumentLanguage; label?: string; short?: boolean }) {
  const b = LANGUAGE_BADGE[language];
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-xs font-normal text-foreground whitespace-nowrap"
      title={label ? `${label}: ${b.name}` : b.name}
      data-testid={`doc-lang-${language}`}
    >
      <span className="font-semibold">{b.code}</span>
      {short ? <span className="sr-only">{b.name}</span> : <span lang={language}>{b.name}</span>}
    </span>
  );
}
