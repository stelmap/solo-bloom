import { useEffect, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
import { FinanceSubnav } from "@/components/finance/FinanceSubnav";
import { ForecastYearSection } from "@/components/finance/FinUxPageSections";
import { AcquisitionEfficiencyBlock } from "@/components/sources/SourceAnalytics";
import { useSetOnboardingState } from "@/hooks/useOnboardingJourney";

/** Year forecast: annual chart and twelve month cards from one calculation (src/lib/finYear.ts). */
export default function FinancialOverviewPage() {
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("finances_opened")); }, []);
  const { markViewed } = useSetOnboardingState();
  useEffect(() => { markViewed("finance"); }, [markViewed]);
  const [year, setYear] = useState(() => new Date().getFullYear());
  return (
    <AppLayout>
      <div className="space-y-5">
        <FinanceSubnav />
        <ForecastYearSection year={year} onYear={setYear} />
        <AcquisitionEfficiencyBlock />
      </div>
    </AppLayout>
  );
}
