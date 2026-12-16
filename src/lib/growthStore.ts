/**
 * ENG-01 — where "already celebrated" is remembered: the `growth` key of the practice's existing
 * profile settings (profiles.onboarding_state). Only achievement ids, days and the on/off choice.
 * Every write re-reads the saved value first and merges, so another device's entries are kept.
 */
import { supabase } from "@/integrations/supabase/client";
import { planCelebrations, readStoredGrowth, type Achievement, type CelebrationPlan, type StoredGrowth } from "./growth";

async function readState(userId: string): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.from("profiles").select("onboarding_state").eq("user_id", userId).single();
  if (error) throw error;
  return (((data as any)?.onboarding_state ?? {}) as Record<string, unknown>);
}
async function writeGrowth(userId: string, state: Record<string, unknown>, growth: StoredGrowth): Promise<void> {
  const { error } = await supabase.from("profiles").update({ onboarding_state: { ...state, growth } } as any).eq("user_id", userId);
  if (error) throw error;
}

/** Plans against the value saved right now and records it before anything is shown. */
export async function commitCelebrations(userId: string, items: Achievement[], today: string): Promise<CelebrationPlan> {
  const state = await readState(userId);
  const plan = planCelebrations(items, state.growth === undefined ? null : readStoredGrowth(state.growth), today);
  if (plan.changed) await writeGrowth(userId, state, plan.next);
  return plan;
}

export async function setCelebrationsOff(userId: string, off: boolean): Promise<StoredGrowth> {
  const state = await readState(userId);
  const next: StoredGrowth = { ...readStoredGrowth(state.growth), off: off ? true : undefined };
  await writeGrowth(userId, state, next);
  return next;
}

/** Same-device guard for the short moment between two tabs reading and writing. */
export function claimShown(userId: string, id: string): boolean {
  try {
    const key = `growth-shown:${userId}`;
    const seen: string[] = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (seen.includes(id)) return false;
    localStorage.setItem(key, JSON.stringify([...seen, id].slice(-200)));
    return true;
  } catch { return true; }
}
