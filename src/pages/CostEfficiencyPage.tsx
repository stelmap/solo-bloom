import { useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { FinanceSubnav } from "@/components/finance/FinanceSubnav";
import { CostsSection } from "@/components/finance/FinUxPageSections";

/** Costs: one consolidated page — the month's costs, then the year charts with their explanations. */
export default function CostEfficiencyPage() {
  useEffect(() => { import("@/lib/analytics").then(({ track }) => track("finances_opened")); }, []);
  return (
    <AppLayout>
      <div className="space-y-5">
        <FinanceSubnav />
        <CostsSection />
      </div>
    </AppLayout>
  );
}
