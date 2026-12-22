import { useAuth } from "@/contexts/AuthContext";
import { getPostAuthRedirect } from "@/lib/authRedirect";
import { Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import { useToast } from "@/hooks/use-toast";

/** How long to wait for a sign-in return to finish before sending the visitor back to sign-in. */
export const SIGN_IN_RETURN_WAIT_MS = 8000;

/** A return from a sign-in provider: still to be completed, or already refused / cancelled. */
export function signInReturn(hash: string, search: string): "pending" | "failed" | null {
  if (/(^|[#?&])error(_description|_code)?=/.test(hash) || /(^|[?&])error(_description|_code)?=/.test(search)) return "failed";
  if (hash.includes("access_token") || /(^|[?&])code=/.test(search)) return "pending";
  return null;
}

// Lazy-load the landing page so authenticated users hitting /dashboard
// (or any other route) don't pay the cost of the marketing bundle.
const LandingPage = lazy(() => import("./LandingPage"));

export default function Index() {
  const { user, loading } = useAuth();
  useEffect(() => { if (!loading && user) document.getElementById('landing-prerender')?.remove(); }, [loading, user]);

  // A return from a sign-in provider: wait for the session before deciding what to show, so the
  // landing page does not flash. A refused / cancelled return, or one that never completes, goes
  // back to sign-in with a message instead of leaving an empty page.
  const { t } = useLanguage();
  const { toast } = useToast();
  const returned = typeof window !== "undefined" ? signInReturn(window.location.hash, window.location.search) : null;
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (returned !== "pending" || user) return;
    const timer = setTimeout(() => setGaveUp(true), SIGN_IN_RETURN_WAIT_MS);
    return () => clearTimeout(timer);
  }, [returned, user]);
  const signInNotCompleted = !loading && !user && (returned === "failed" || (returned === "pending" && gaveUp));
  useEffect(() => {
    if (signInNotCompleted) toast({ title: t("errors.auth.oauthFailed"), variant: "destructive" });
  }, [signInNotCompleted]); // eslint-disable-line react-hooks/exhaustive-deps

  if (signInNotCompleted) return <Navigate to="/auth" replace />;

  if (loading || (returned === "pending" && !user)) {
    return <div className="min-h-screen bg-background" aria-hidden="true" />;
  }

  if (user) {
    return <Navigate to={getPostAuthRedirect()} replace />;
  }


  return (
    <Suspense
      fallback={<div className="min-h-screen bg-background" aria-hidden="true" />}
    >
      <LandingPage />
    </Suspense>
  );
}
