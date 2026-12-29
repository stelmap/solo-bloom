import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoWriteGuard } from "@/hooks/useDemoWorkspace";
import { useDeleteIncomeConfirmation } from "@/hooks/useData";
import { detachReceipt, listSessionReceipts, refreshMeetingAfterRemoval, type SessionReceiptRow } from "@/lib/sessionReceiptStore";

/** Payments recorded for a meeting; refreshed with every payment change (shares the allocations key). */
export function useSessionReceipts(appointmentId: string | undefined, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["appointment-allocations", "receipts", appointmentId],
    queryFn: () => listSessionReceipts(supabase, appointmentId!),
    enabled: !!user && !!appointmentId && enabled,
  });
}

const REFRESH = [
  "appointments", "dashboard-stats", "client-appointments", "group-sessions",
  "income", "income-all", "income-sum", "client-income", "expected-payments", "tax-accrual-status", "invoices",
  "client-allocations", "appointment-allocations", "client-credit-balance", "client-debt", "payment-audit",
];

/**
 * Removes a wrongly recorded payment from a meeting that is not closed: a payment wholly for
 * this meeting goes through the existing payment deletion; a shared one is only detached.
 */
export function useRemoveSessionReceipt() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const assertCanWrite = useDemoWriteGuard();
  const deleteIncome = useDeleteIncomeConfirmation();
  return useMutation({
    mutationFn: async ({ receipt, appointmentId }: { receipt: SessionReceiptRow; appointmentId: string }) => {
      assertCanWrite();
      if (!user) throw new Error("RECEIPT_NOT_FOUND");
      if (receipt.kind === "detach") await detachReceipt(supabase, user.id, receipt.allocationId!, appointmentId);
      else await deleteIncome.mutateAsync(receipt.incomeId);
      await refreshMeetingAfterRemoval(supabase, appointmentId);
    },
    onSettled: () => REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] })),
  });
}
