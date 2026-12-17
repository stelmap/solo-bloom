import { FileText, FolderOpen, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { agreementCatalogText } from "@/i18n/agreementCatalogText";
import {
  DOCUMENT_LANGUAGES, LANGUAGE_BADGE, STARTER_KEYS, starterBody,
  type DocumentLanguage, type StarterKey,
} from "@/lib/agreementStarters";

/** "Обрати шаблон": three document kinds, each in Ukrainian and Polish; a button adds the draft or opens the saved one. */
export function StarterCatalog({ lang, existing, busy, onPick }: {
  /** Interface language (labels only; the document language is the button's own). */
  lang: string;
  existing: (key: StarterKey, language: DocumentLanguage) => boolean;
  busy: string | null;
  onPick: (key: StarterKey, language: DocumentLanguage) => void;
}) {
  const text = agreementCatalogText(lang);
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{text.title}</CardTitle>
        <p className="text-xs text-muted-foreground">{text.intro}</p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border" aria-label={text.title}>
          {STARTER_KEYS.map((key) => (
            <li key={key} className="py-3 first:pt-0 last:pb-0 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" data-testid={`starter-row-${key}`}>
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground flex items-center gap-2">
                  <FileText className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden /> {text.kinds[key].label}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{text.kinds[key].hint}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {DOCUMENT_LANGUAGES.map((language) => {
                  const has = existing(key, language);
                  const badge = LANGUAGE_BADGE[language];
                  const action = has ? text.open : text.add;
                  const slot = `${key}:${language}`;
                  const native = starterBody(key, language).name;
                  return (
                    <Button
                      key={language}
                      type="button"
                      size="sm"
                      variant={has ? "outline" : "secondary"}
                      disabled={busy !== null}
                      aria-busy={busy === slot}
                      aria-label={text.actionLabel(action, native, `${badge.code} ${badge.name}`)}
                      title={native}
                      data-state={has ? "existing" : "new"}
                      onClick={() => onPick(key, language)}
                    >
                      {has ? <FolderOpen className="w-3.5 h-3.5 mr-1" aria-hidden /> : <Plus className="w-3.5 h-3.5 mr-1" aria-hidden />}
                      <span className="font-semibold mr-1">{badge.code}</span>
                      <span lang={language}>{badge.name}</span>
                      <span className="ml-1.5 text-muted-foreground">· {busy === slot ? text.adding : action}</span>
                    </Button>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
