import { useLanguage } from "@/i18n/LanguageContext";
import { paddleFieldHelp } from "@/i18n/plansPaywallText";
import { cn } from "@/lib/utils";

/** Ukrainian-only note explaining the English fields of Paddle's payment form. */
export function PaddleCheckoutHelp({ id, className }: { id?: string; className?: string }) {
  const { lang } = useLanguage();
  const help = paddleFieldHelp(lang);
  if (!help) return null;
  return (
    <p id={id} data-testid="paddle-field-help" className={cn("text-xs leading-5 text-muted-foreground", className)}>
      {help.title}{" "}
      {help.fields.map((f, i) => (
        <span key={f.en}>
          <span lang="en" className="font-medium text-foreground">{f.en}</span> — {f.meaning}
          {i < help.fields.length - 1 ? ", " : "."}
        </span>
      ))}
    </p>
  );
}
