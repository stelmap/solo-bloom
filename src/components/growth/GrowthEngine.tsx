import { useEffect, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Sparkles, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useProfile } from "@/hooks/useData";
import { useGrowth } from "@/hooks/useGrowth";
import { useLanguage } from "@/i18n/LanguageContext";
import { growthLang, gx, monthLabel, type GxKey } from "@/i18n/growthText";
import { onTracked } from "@/lib/analytics";
import { armGrowth, disarmGrowth, growthSnapshot, microAllowed, onGrowthSignal, showMajor, SIGNAL_OF_EVENT, subscribeGrowth, type GrowthSignal } from "@/lib/growthSignals";
import { claimShown, commitCelebrations } from "@/lib/growthStore";
import { achievementTitle, CelebrationDialog } from "./AchievementsPanel";

const MICRO: Record<GrowthSignal, GxKey> = { payment: "mPayment", meeting: "mMeeting", client: "mClient" };
const done = new Set<string>();
let chain: Promise<unknown> = Promise.resolve();

/** Loads the figures, records what is newly true and shows at most one celebration and one notice. */
function Evaluator() {
  const g = useGrowth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const earnedIds = g.ready ? g.items.filter((a) => a.earned).map((a) => a.id).join("|") : null;
  useEffect(() => {
    if (earnedIds === null || !g.userId) return;
    const key = `${g.userId}:${g.today}:${earnedIds}`;
    if (done.has(key)) return;
    done.add(key);
    const { userId, items, today, lang } = g;
    chain = chain.then(async () => {
      const plan = await commitCelebrations(userId!, items, today);
      if (plan.changed) void qc.invalidateQueries({ queryKey: ["profile"] });
      if (plan.notice && claimShown(userId!, plan.notice.id)) {
        toast(gx(lang, "newOne"), { description: achievementTitle(lang, plan.notice), icon: <Trophy className="h-4 w-4 text-primary" />, duration: 7000,
          action: { label: gx(lang, "view"), onClick: () => navigate("/dashboard?achievements=1") } });
      }
      const m = plan.major;
      if (m && claimShown(userId!, m.id)) {
        const label = m.period ? monthLabel(lang, m.period) : "";
        const [title, body]: [GxKey, GxKey] = m.family === "record" ? ["cRecordTitle", "cRecordBody"] : m.family === "goal" ? ["cGoalTitle", "cGoalBody"] : ["cCoveredTitle", "cCoveredBody"];
        showMajor({ id: m.id, title: gx(lang, title), body: gx(lang, body, label) });
      }
    }).catch(() => { done.delete(key); /* not recorded = not shown; the next load tries again */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [earnedIds, g.userId, g.today]);
  return null;
}

/**
 * Mounted once per signed-in page (AppLayout). Stays idle until an action signal or a page that
 * shows achievements asks for an evaluation, so other pages load nothing extra.
 */
export function GrowthEngine() {
  const { lang: appLang } = useLanguage();
  const lang = growthLang(appLang);
  const { data: profile } = useProfile();
  const off = (profile as any)?.onboarding_state?.growth?.off === true;
  const snap = useSyncExternalStore(subscribeGrowth, growthSnapshot);

  useEffect(() => {
    const react = (s: GrowthSignal) => {
      armGrowth();
      if (!off && microAllowed(s, Date.now())) toast(gx(lang, MICRO[s]), { icon: <Sparkles className="h-4 w-4 text-primary" />, duration: 3500 });
    };
    const offSignal = onGrowthSignal(react);
    const offTracked = onTracked((e) => { const s = SIGNAL_OF_EVENT[e]; if (s) react(s); });
    return () => { offSignal(); offTracked(); };
  }, [lang, off]);
  useEffect(() => disarmGrowth, []);

  return (
    <>
      {snap.armed && <Evaluator />}
      <CelebrationDialog open={!!snap.major && !off} onClose={() => showMajor(null)} title={snap.major?.title ?? ""} body={snap.major?.body ?? ""} lang={lang} />
    </>
  );
}
