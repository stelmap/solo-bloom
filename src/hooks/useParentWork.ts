import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoWriteGuard } from "@/hooks/useDemoWorkspace";
import { CHILD_UI_ENABLED } from "@/lib/featureVisibility";

/**
 * CHILD-07: the private notes on work with a child's parents (one record per child).
 * Read only here; no email, reminder, export or sync code reads it. The parent-meeting reminder itself
 * lives on each child–guardian link (hooks/useGuardians), not here.
 */
const db = supabase as any;

export function useParentWorkNotes(clientId: string | undefined) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["parent-work", user?.id, clientId],
    enabled: !!user && !!clientId && CHILD_UI_ENABLED,
    queryFn: async (): Promise<string> => {
      const { data, error } = await db.from("child_parent_work").select("notes").eq("client_id", clientId).maybeSingle();
      if (error) throw error;
      return data?.notes ?? "";
    },
  });
}

export function useSaveParentWorkNotes(clientId: string | undefined) {
  const { user } = useAuth();
  const assertCanWrite = useDemoWriteGuard();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (notes: string) => {
      assertCanWrite();
      const { error } = await db.from("child_parent_work").upsert({ notes, user_id: user!.id, client_id: clientId }, { onConflict: "client_id" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["parent-work"] }),
  });
}
