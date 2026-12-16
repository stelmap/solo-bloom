/**
 * ENG-01 presentational pieces: the achievements list and the celebration window. No data hook
 * and no backend client here, so the preview mockups can show them with fictional values.
 */
import { BadgeCheck, CalendarCheck, Coins, Eye, Flag, Globe, Star, Target, Trophy, UserPlus, Users, UsersRound, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { FxLang } from "@/i18n/finUxText";
import { dayLabel, gx, monthLabel } from "@/i18n/growthText";
import { achievementLists, type Achievement, type Family } from "@/lib/growth";

const ICON: Record<Family, LucideIcon> = {
  payment: Coins, clients: Users, meetings: CalendarCheck, group: UsersRound, break_even: Trophy, goal: Target,
  record: Star, streak: Flag, published: Globe, visitors: Eye, profile_client: UserPlus, bookers: BadgeCheck,
};

export const achievementTitle = (lang: FxLang, a: Achievement) => gx(lang, a.title, a.period ? monthLabel(lang, a.period) : a.arg ?? "");

function Row({ a, lang, tone, right, sub }: { a: Achievement; lang: FxLang; tone: "earned" | "open" | "off"; right?: string; sub?: string }) {
  const Icon = ICON[a.family];
  return (
    <li className="flex items-start gap-3 py-2" data-testid={`ach-${a.id}`} data-tone={tone}>
      <span className={cn("mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full", tone === "earned" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}><Icon className="h-4 w-4" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm leading-snug", tone === "earned" ? "font-semibold" : "font-medium", tone === "off" && "text-muted-foreground")}>{achievementTitle(lang, a)}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        {tone === "open" && a.progress && a.progress.target > 1 && (
          <div className="mt-1.5 h-1.5 rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={a.progress.target} aria-valuenow={a.progress.now} aria-label={achievementTitle(lang, a)}>
            <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.round((a.progress.now / a.progress.target) * 100)}%` }} />
          </div>
        )}
      </div>
      {right && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{right}</span>}
    </li>
  );
}

export function AchievementsList({ lang, items, recorded }: { lang: FxLang; items: Achievement[]; recorded?: Record<string, string> }) {
  const l = achievementLists(items, recorded);
  const reason = (a: Achievement) => gx(lang, a.family === "visitors" ? "nmVisitors" : a.family === "goal" ? "nmGoal" : "nmOther");
  const Section = ({ title, children, testId }: { title: string; children: React.ReactNode; testId: string }) => (
    <section data-testid={testId}><h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3><ul className="mt-1 divide-y divide-border">{children}</ul></section>
  );
  return (
    <div className="space-y-4">
      {l.earned.length === 0 ? <p className="rounded-xl bg-muted/50 p-3 text-sm text-muted-foreground" data-testid="ach-empty">{gx(lang, "empty")}</p> : (
        <Section title={`${gx(lang, "earned")} · ${l.earned.length}`} testId="ach-earned">
          {l.earned.map((a) => <Row key={a.id} a={a} lang={lang} tone="earned" right={a.period ? undefined : l.when(a) ? dayLabel(lang, l.when(a)) : undefined} />)}
        </Section>
      )}
      {l.next.length > 0 && (
        <Section title={gx(lang, "next")} testId="ach-next">
          {l.next.map((a) => <Row key={a.id} a={a} lang={lang} tone="open" right={a.progress && a.progress.target > 1 ? gx(lang, "progress", a.progress.now, a.progress.target) : undefined} />)}
        </Section>
      )}
      {l.unmeasured.length > 0 && (
        <Section title={gx(lang, "unmeasured")} testId="ach-unmeasured">
          {l.unmeasured.map((a) => <Row key={a.id} a={a} lang={lang} tone="off" sub={reason(a)} />)}
        </Section>
      )}
    </div>
  );
}

export function AchievementsDialog({ open, onClose, lang, items, recorded, on, onToggle, busy, error }: {
  open: boolean; onClose: () => void; lang: FxLang; items: Achievement[]; recorded?: Record<string, string>;
  on: boolean; onToggle?: (on: boolean) => void; busy?: boolean; error?: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-lg overflow-y-auto" data-testid="ach-dialog">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Trophy className="h-5 w-5 text-primary" aria-hidden="true" />{gx(lang, "title")}</DialogTitle></DialogHeader>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <AchievementsList lang={lang} items={items} recorded={recorded} />}
        <div className="flex items-start gap-3 border-t border-border pt-3">
          <Switch id="growth-on" checked={on} disabled={busy || !onToggle} onCheckedChange={(v) => onToggle?.(v)} data-testid="ach-switch" />
          <div><Label htmlFor="growth-on" className="text-sm font-medium">{gx(lang, "opt")}</Label><p className="text-xs text-muted-foreground">{gx(lang, "optHint")}</p></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const PIECE_COLORS = ["hsl(var(--primary))", "hsl(var(--secondary))", "hsl(var(--primary-border))", "hsl(var(--success))"];

/** A short burst of paper pieces; not rendered at all when the visitor prefers reduced motion. */
function Confetti() {
  if (reducedMotion()) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" data-testid="confetti">
      {Array.from({ length: 28 }, (_, i) => (
        <span key={i} className="growth-confetti-piece absolute top-0 block h-2.5 w-1.5 rounded-[1px]"
          style={{ left: `${(i * 37) % 100}%`, background: PIECE_COLORS[i % PIECE_COLORS.length], animationDelay: `${(i % 7) * 70}ms`, ["--growth-drift" as string]: `${((i % 5) - 2) * 14}px` }} />
      ))}
    </div>
  );
}

/** The major, dismissible celebration: trophy, one sentence, one button. */
export function CelebrationDialog({ open, onClose, title, body, lang }: { open: boolean; onClose: () => void; title: string; body: string; lang: FxLang }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm overflow-hidden text-center" data-testid="celebration">
        {open && <Confetti />}
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-secondary text-primary"><Trophy className="h-8 w-8" aria-hidden="true" /></div>
        <DialogHeader className="sm:text-center"><DialogTitle className="text-xl">{title}</DialogTitle><DialogDescription className="text-sm text-muted-foreground">{body}</DialogDescription></DialogHeader>
        <Button onClick={onClose} className="mx-auto" data-testid="celebration-close">{gx(lang, "close")}</Button>
      </DialogContent>
    </Dialog>
  );
}
