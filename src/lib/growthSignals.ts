/**
 * ENG-01 — a tiny in-memory channel between "something good just happened" and the one place
 * that reacts to it (components/growth/GrowthEngine). No data, no storage, no network.
 */
export type GrowthSignal = "payment" | "meeting" | "client";
export interface MajorCelebration { id: string; title: string; body: string }

type Listener = () => void;
const listeners = new Set<Listener>();
const signalListeners = new Set<(s: GrowthSignal) => void>();
let state: { armed: boolean; major: MajorCelebration | null } = { armed: false, major: null };
const set = (next: Partial<typeof state>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };

export const subscribeGrowth = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const growthSnapshot = () => state;
/** Ask for achievements to be evaluated (loads the figures they need). */
export const armGrowth = () => { if (!state.armed) set({ armed: true }); };
/** Leaving a page stops the evaluation; a page that shows achievements asks again. */
export const disarmGrowth = () => { if (state.armed) set({ armed: false }); };
export const showMajor = (major: MajorCelebration | null) => set({ major });
export const onGrowthSignal = (l: (s: GrowthSignal) => void) => { signalListeners.add(l); return () => { signalListeners.delete(l); }; };
export function growthSignal(s: GrowthSignal): void { signalListeners.forEach((l) => { try { l(s); } catch { /* a message must never break a save */ } }); }

/** Existing action events that count as a signal. */
export const SIGNAL_OF_EVENT: Record<string, GrowthSignal> = { income_created: "payment", payment_marked_paid: "payment", session_completed: "meeting", client_created: "client" };

/** At most one short message per kind in this window, so entering several records in a row stays quiet. */
export const MICRO_GAP_MS = 10 * 60 * 1000;
const lastShown = new Map<GrowthSignal, number>();
export function microAllowed(s: GrowthSignal, now: number): boolean {
  const last = lastShown.get(s);
  if (last !== undefined && now - last < MICRO_GAP_MS) return false;
  lastShown.set(s, now); return true;
}
export const resetGrowthSignals = () => { lastShown.clear(); state = { armed: false, major: null }; };
