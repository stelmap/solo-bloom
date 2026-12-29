import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoWriteGuard } from "@/hooks/useDemoWorkspace";
import { fetchReceiptContext, listSessionReceipts, saveReceiptEdit, type SaveReceiptEditInput } from "@/lib/sessionReceiptStore";

/** Receipts recorded for a meeting; refreshed with every payment change (shares the allocations key). */
export function useSessionReceipts(appointmentId: string | undefined, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["appointment-allocations", "receipts", appointmentId],
    queryFn: () => listSessionReceipts(supabase, appointmentId!),
    enabled: !!user && !!appointmentId && enabled,
  });
}

export function useReceiptEditContext(incomeId: string | undefined, appointmentId: string | undefined, enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["appointment-allocations", "receipt-edit", incomeId, appointmentId],
    queryFn: () => fetchReceiptContext(supabase, incomeId!, appointmentId!),
    enabled: !!user && !!incomeId && !!appointmentId && enabled,
    staleTime: 0, gcTime: 0,
  });
}

const REFRESH = [
  "appointments", "dashboard-stats", "client-appointments", "group-sessions",
  "income", "income-all", "income-sum", "income-registry", "client-income", "expected-payments", "tax-accrual-status", "invoices",
  "client-allocations", "appointment-allocations", "client-credit-balance", "client-debt", "payment-audit",
];

/** Saves one edited receipt; Calendar, client card, Income, Dashboard and invoices re-read afterwards. */
export function useSaveReceiptEdit() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const assertCanWrite = useDemoWriteGuard();
  return useMutation({
    mutationFn: async (input: SaveReceiptEditInput) => {
      assertCanWrite();
      if (!user) throw new Error("RECEIPT_NOT_FOUND");
      return saveReceiptEdit(supabase, user.id, input);
    },
    onSettled: () => REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] })),
  });
}
