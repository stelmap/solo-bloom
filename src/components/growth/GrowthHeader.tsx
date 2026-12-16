import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { useGrowth } from "@/hooks/useGrowth";
import { gx } from "@/i18n/growthText";
import { greetingAchievement } from "@/lib/growth";
import { armGrowth } from "@/lib/growthSignals";
import { setCelebrationsOff } from "@/lib/growthStore";
import { achievementTitle, AchievementsDialog } from "./AchievementsPanel";

/** Dashboard greeting subtitle: one verified achievement when there is one, the usual line otherwise. */
export function GrowthGreeting({ fallback }: { fallback: string }) {
  const g = useGrowth();
  useEffect(() => { armGrowth(); }, []);
  const hit = g.ready ? greetingAchievement(g.items, g.stored, g.today) : null;
  if (!hit) return <>{fallback}</>;
  return <span data-testid="growth-greeting" data-kind={hit.kind}>{hit.kind === "covered" ? gx(g.lang, "gCovered") : gx(g.lang, "gRecent", achievementTitle(g.lang, hit.item))}</span>;
}

/** Compact entry to "My achievements" — a button in the dashboard header, no menu item. */
export function AchievementsButton() {
  const g = useGrowth();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const open = params.get("achievements") === "1";
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const setOpen = (o: boolean) => setParams((prev) => { const n = new URLSearchParams(prev); if (o) n.set("achievements", "1"); else n.delete("achievements"); return n; }, { replace: true });
  const count = g.items.filter((a) => a.earned).length;
  const toggle = async (on: boolean) => {
    if (!g.userId || busy) return;
    setBusy(true); setFailed(false);
    try { await setCelebrationsOff(g.userId, !on); await qc.invalidateQueries({ queryKey: ["profile"] }); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="ach-open"
        className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-semibold text-foreground shadow-sm hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />{gx(g.lang, "title")}
        {g.ready && count > 0 && <span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums text-primary" data-testid="ach-count">{count}</span>}
      </button>
      <AchievementsDialog open={open} onClose={() => setOpen(false)} lang={g.lang} items={g.items} recorded={g.stored?.got} on={!g.off}
        onToggle={g.ready ? toggle : undefined} busy={busy} error={g.error ? gx(g.lang, "loadFail") : failed ? gx(g.lang, "optFail") : null} />
    </>
  );
}
